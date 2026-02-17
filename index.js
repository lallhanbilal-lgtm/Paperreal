import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import session from 'express-session';
import bookRoutes from './routes/book.js';
import {
  initDatabase,
  createUser,
  findUserByEmail,
  verifyPassword,
  savePayment,
  createOrUpdateSubscription,
  getSubscription,
  saveReferral,
  getReferral,
  updateReferral,
  getDemoUsage,
  incrementDemoUsage
} from './database.js';
import {
  createPaymentLink,
  verifyPaymentLink,
  markPaymentComplete,
  activateSubscription
} from './secure-payment.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.set('trust proxy', 1);
app.use(session({
  secret: process.env.SESSION_SECRET || 'paperify-default-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { 
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000 
  }
}));

function loadBoardData(board) {
  try {
    const safeBoard = board.trim().toLowerCase();
    const filePath = path.join(__dirname, 'syllabus', `${safeBoard}_board_syllabus.json`);
    if (!fs.existsSync(filePath)) return [];
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    console.error(`Error loading ${board} board:`, error);
    return [];
  }
}

const REFERRAL_REQUIRED_PAID_USERS = 10;
const REFERRAL_FREE_PAPER_LIMIT = 15;
const DEMO_LIMIT = 4;
const STRIPE_PLANS = {
  weekly_unlimited: { amount: 450, discountAmount: 400, name: 'Weekly Unlimited (14 Days)', backendPlan: 'weekly_unlimited', durationDays: 14 },
  monthly_specific: { amount: 800, discountAmount: 750, name: 'Monthly Specific (30 Papers)', backendPlan: 'monthly_specific', durationDays: 30 },
  monthly_unlimited: { amount: 1200, discountAmount: 1150, name: 'Monthly Unlimited (30 Days)', backendPlan: 'monthly_unlimited', durationDays: 30 }
};

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function generateReferralCode(email) {
  const base = normalizeEmail(email).split('@')[0].replace(/[^a-z0-9]/g, '').slice(0, 6).toUpperCase() || 'USER';
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}${suffix}`;
}

async function ensureReferralProfile(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return null;
  let profile = await getReferral(normalizedEmail);
  if (!profile) {
    await saveReferral(normalizedEmail, generateReferralCode(normalizedEmail));
    profile = await getReferral(normalizedEmail);
  }
  return profile;
}

async function getReferralStatus(email) {
  const profile = await ensureReferralProfile(email);
  if (!profile) return null;
  const paidReferralUsers = JSON.parse(profile.paid_referral_users || '[]');
  const paidReferrals = paidReferralUsers.length;
  const unlocked = paidReferrals >= REFERRAL_REQUIRED_PAID_USERS || !!profile.unlocked_at;
  if (unlocked && !profile.unlocked_at) {
    await updateReferral(email, { unlockedAt: new Date().toISOString() });
  }
  return {
    referralCode: profile.referral_code,
    referredBy: profile.referred_by || null,
    paidReferrals,
    requiredPaidReferrals: REFERRAL_REQUIRED_PAID_USERS,
    unlocked,
    freePaperCount: profile.free_paper_count || 0,
    freePaperLimit: REFERRAL_FREE_PAPER_LIMIT
  };
}

async function applyReferralCode(userEmail, referralCode) {
  const normalizedCode = String(referralCode || '').trim().toUpperCase();
  if (!normalizedCode) return { ok: false, error: 'Referral code is required' };
  const userProfile = await getReferral(normalizeEmail(userEmail));
  if (!userProfile) return { ok: false, error: 'User not found' };
  if (userProfile.referred_by) return { ok: false, error: 'Referral code already applied' };
  if (userProfile.referral_code === normalizedCode) return { ok: false, error: 'Cannot use own code' };
  await updateReferral(normalizeEmail(userEmail), { referredBy: normalizedCode });
  return { ok: true };
}

async function creditReferrerForPaidUser(paidUserEmail) {
  const paidUserProfile = await getReferral(normalizeEmail(paidUserEmail));
  if (!paidUserProfile || !paidUserProfile.referred_by) return { credited: false };
  const referrerProfile = await getReferral(paidUserProfile.referred_by);
  if (!referrerProfile) return { credited: false };
  const paidReferralUsers = JSON.parse(referrerProfile.paid_referral_users || '[]');
  if (paidReferralUsers.includes(normalizeEmail(paidUserEmail))) return { credited: false, alreadyCredited: true };
  paidReferralUsers.push(normalizeEmail(paidUserEmail));
  const updateData = { paidReferralUsers };
  if (paidReferralUsers.length >= REFERRAL_REQUIRED_PAID_USERS) {
    updateData.unlockedAt = new Date().toISOString();
  }
  await updateReferral(referrerProfile.email, updateData);
  return { credited: true, paidReferrals: paidReferralUsers.length };
}

function parseBooks(booksInput) {
  try {
    if (!booksInput) return [];
    if (Array.isArray(booksInput)) return booksInput;
    return JSON.parse(booksInput);
  } catch {
    return [];
  }
}

function getPlanConfigOrNull(planKey) {
  return STRIPE_PLANS[planKey] || null;
}

function getUserEmailFromRequest(req) {
  return normalizeEmail(req.session?.userEmail || req.body?.userEmail || '');
}

// Auth Routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, subject, age, institution, country, preferredBooks, referralCode } = req.body;
    const existingUser = await findUserByEmail(email);
    if (existingUser) return res.status(400).json({ error: 'User already exists' });
    const userId = await createUser({ email, password, name, subject, age, institution, country, preferredBooks });
    req.session.userId = userId;
    req.session.userEmail = email;
    await ensureReferralProfile(email);
    if (referralCode) await applyReferralCode(email, referralCode);
    res.json({ success: true, userId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await findUserByEmail(email);
    if (!user || !await verifyPassword(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    req.session.userId = user.id;
    req.session.userEmail = user.email;
    await ensureReferralProfile(user.email);
    res.json({ success: true, user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const user = await findUserByEmail(req.session.userEmail);
  res.json({ user: { id: user.id, email: user.email, name: user.name } });
});

app.get('/api/referral/status', async (req, res) => {
  try {
    if (!req.session?.userEmail) return res.status(401).json({ success: false, error: 'Please login' });
    const status = await getReferralStatus(req.session.userEmail);
    res.json({ success: true, referral: status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/referral/apply', async (req, res) => {
  try {
    if (!req.session?.userEmail) return res.status(401).json({ success: false, error: 'Please login' });
    const result = await applyReferralCode(req.session.userEmail, req.body?.referralCode);
    if (!result.ok) return res.status(400).json({ success: false, error: result.error });
    res.json({ success: true, message: 'Referral code applied' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/user/subscription', async (req, res) => {
  try {
    if (!req.session.userId) return res.json({ subscription: null });
    const sub = await getSubscription(req.session.userId);
    if (sub) {
      const now = new Date();
      const expiresAt = new Date(sub.expiresAt);
      const daysRemaining = Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24));
      res.json({
        subscription: {
          plan: sub.plan,
          books: sub.books,
          expiresAt: sub.expiresAt,
          isExpired: false,
          daysRemaining,
          isActive: true
        }
      });
    } else {
      res.json({ subscription: null });
    }
  } catch (error) {
    res.json({ subscription: null });
  }
});

app.post('/api/payment/create-link', async (req, res) => {
  try {
    const userEmail = getUserEmailFromRequest(req);
    if (!userEmail) return res.status(401).json({ success: false, error: 'Please login first' });
    const planKey = req.body?.plan;
    const plan = getPlanConfigOrNull(planKey);
    if (!plan) return res.status(400).json({ success: false, error: 'Invalid plan' });
    const books = parseBooks(req.body?.books);
    if (planKey === 'monthly_specific' && books.length !== 1) {
      return res.status(400).json({ success: false, error: 'Monthly specific requires 1 book' });
    }
    const discountEnabled = req.body?.applyDiscount === true;
    const finalAmount = discountEnabled ? plan.discountAmount : plan.amount;
    const linkId = await createPaymentLink(userEmail, plan.backendPlan, finalAmount, books);
    res.json({
      success: true,
      linkId,
      amount: finalAmount,
      originalAmount: plan.amount,
      discountApplied: discountEnabled,
      plan: planKey,
      paymentUrl: `${req.protocol}://${req.get('host')}/payment/${linkId}`
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/payment/confirm/:linkId', async (req, res) => {
  try {
    const { linkId } = req.params;
    const { confirmCode } = req.body;
    const verification = await verifyPaymentLink(linkId);
    if (!verification.valid) return res.status(400).json({ success: false, error: verification.error });
    if (!confirmCode || confirmCode.length < 6) {
      return res.status(400).json({ success: false, error: 'Valid confirmation code required' });
    }
    await markPaymentComplete(linkId);
    const subscription = await activateSubscription(linkId);
    if (!subscription) return res.status(500).json({ success: false, error: 'Failed to activate' });
    const user = await findUserByEmail(subscription.userEmail);
    if (user) {
      const durationDays = subscription.plan === 'weekly_unlimited' ? 14 : 30;
      await createOrUpdateSubscription(user.id, user.email, subscription.plan, subscription.books, durationDays);
    }
    await creditReferrerForPaidUser(subscription.userEmail);
    res.json({ success: true, message: 'Payment confirmed! Subscription activated.', expiresAt: subscription.expiresAt });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/payment/:linkId', async (req, res) => {
  const { linkId } = req.params;
  const verification = await verifyPaymentLink(linkId);
  if (!verification.valid) return res.render('payment-error', { error: verification.error });
  res.render('payment-page', { link: verification.link });
});

app.post('/api/demo/track', async (req, res) => {
  try {
    const userId = req.body.userId || 'guest';
    const isGuest = userId.startsWith('guest_') || userId === 'guest';
    if (isGuest) {
      const count = await incrementDemoUsage(userId);
      return res.json({ count, limit: DEMO_LIMIT });
    }
    const userEmail = req.session.userEmail;
    if (!userEmail) return res.status(401).json({ error: 'Session expired' });
    const referral = await getReferralStatus(userEmail);
    if (referral?.unlocked) {
      return res.json({ count: 0, limit: 99999, unlimited: true, plan: 'referral_unlocked', referral });
    }
    const activeSub = await getSubscription(req.session.userId);
    if (activeSub) {
      if (activeSub.plan === 'monthly_specific') {
        const count = await incrementDemoUsage(`${userEmail}_monthly`);
        return res.json({ count, limit: 30, plan: 'monthly_specific' });
      }
      return res.json({ count: 0, limit: 99999, unlimited: true, plan: activeSub.plan });
    }
    const profile = await getReferral(userEmail);
    const freeUsed = profile?.free_paper_count || 0;
    if (freeUsed >= REFERRAL_FREE_PAPER_LIMIT) {
      return res.json({ count: freeUsed, limit: REFERRAL_FREE_PAPER_LIMIT, plan: 'referral_free', error: 'Free limit reached', referral });
    }
    await updateReferral(userEmail, { freePaperCount: freeUsed + 1 });
    return res.json({ count: freeUsed + 1, limit: REFERRAL_FREE_PAPER_LIMIT, plan: 'referral_free', referral });
  } catch (error) {
    res.json({ error: error.message });
  }
});

app.get('/api/demo/check', async (req, res) => {
  try {
    const userId = req.query.userId || 'guest';
    const isGuest = userId.startsWith('guest_') || userId === 'guest';
    if (isGuest) {
      const count = await getDemoUsage(userId);
      return res.json({ count, limit: DEMO_LIMIT });
    }
    const userEmail = req.session.userEmail;
    if (!userEmail) return res.json({ count: 0, limit: DEMO_LIMIT, error: 'Please login' });
    const referral = await getReferralStatus(userEmail);
    if (referral?.unlocked) return res.json({ count: 0, limit: 99999, unlimited: true, plan: 'referral_unlocked', referral });
    const activeSub = await getSubscription(req.session.userId);
    if (activeSub) {
      if (activeSub.plan === 'monthly_specific') {
        const count = await getDemoUsage(`${userEmail}_monthly`);
        return res.json({ count, limit: 30, plan: 'monthly_specific' });
      }
      return res.json({ count: 0, limit: 99999, unlimited: true, plan: activeSub.plan });
    }
    const profile = await getReferral(userEmail);
    const count = profile?.free_paper_count || 0;
    if (count >= REFERRAL_FREE_PAPER_LIMIT) {
      return res.json({ count, limit: REFERRAL_FREE_PAPER_LIMIT, plan: 'referral_free', error: 'Free limit reached', referral });
    }
    return res.json({ count, limit: REFERRAL_FREE_PAPER_LIMIT, plan: 'referral_free', referral });
  } catch (error) {
    res.json({ count: 0, limit: DEMO_LIMIT, error: error.message });
  }
});

app.get('/api/data/:board', (req, res) => res.json(loadBoardData(req.params.board)));

app.get('/api/books/all', (req, res) => {
  try {
    const boards = ['punjab', 'sindh', 'fedral'];
    const allBooks = new Set();
    boards.forEach(board => {
      const data = loadBoardData(board);
      if (Array.isArray(data)) {
        data.forEach(classData => {
          if (classData.subjects && Array.isArray(classData.subjects)) {
            classData.subjects.forEach(subject => {
              const name = subject.name?.en || subject.name;
              if (name) allBooks.add(name.trim());
            });
          }
        });
      }
    });
    res.json({ books: Array.from(allBooks).sort() });
  } catch (error) {
    res.status(500).json({ books: [], error: error.message });
  }
});

app.get('/api/subjects/:board/:class/:group', (req, res) => {
  try {
    const { board, class: className, group } = req.params;
    const data = loadBoardData(board);
    const classData = data.find(c => c.class.toString() === className.toString());
    if (!classData) return res.json([]);
    const science = ['biology', 'chemistry', 'physics', 'mathematics', 'computer science', 'english', 'urdu'];
    const arts = ['civics', 'food and nutrition', 'general mathematics', 'general science', 'home economics', 'pakistan studies', 'physical education', 'poultry farming', 'english', 'urdu', 'islamic studies', 'history', 'geography', 'economics'];
    let subjects = [];
    if (classData.subjects && Array.isArray(classData.subjects)) {
      if (group.toLowerCase() === 'all') {
        subjects = classData.subjects;
      } else {
        subjects = classData.subjects.filter(subject => {
          const name = (subject.name?.en || subject.name || '').toLowerCase().trim();
          if (group.toLowerCase() === 'science') return science.includes(name);
          if (group.toLowerCase() === 'arts') return arts.includes(name);
          return false;
        });
      }
    }
    res.json(subjects);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load subjects' });
  }
});

app.get('/api/subjects/:board/:class', (req, res) => {
  try {
    const { board, class: className } = req.params;
    const data = loadBoardData(board);
    const classData = data.find(c => c.class.toString() === className.toString());
    if (!classData) return res.json([]);
    const subjects = (classData.subjects || []).map(subject => ({
      ...subject,
      displayName: subject.name?.en || subject.name || 'Unknown'
    }));
    res.json(subjects);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load subjects' });
  }
});

app.get('/api/chapters/:board/:class/:subject', (req, res) => {
  try {
    const { board, class: className, subject } = req.params;
    const data = loadBoardData(board);
    const classData = data.find(c => c.class.toString() === className.toString());
    if (!classData) return res.json([]);
    const decodedSubject = decodeURIComponent(subject).toLowerCase().trim();
    const subjectData = classData.subjects.find(s => {
      const name = s.name?.en || s.name || '';
      return name.toLowerCase().trim() === decodedSubject;
    });
    if (!subjectData) return res.json([]);
    const chapters = (subjectData.chapters || []).map(ch => ({
      title: ch.chapter?.en || ch.chapter || ch.title,
      title_ur: ch.chapter?.ur || ''
    }));
    res.json(chapters);
  } catch (error) {
    res.json([]);
  }
});

app.use('/book', bookRoutes);
app.get('/', (req, res) => {
  const superEmail = process.env.SUPERUSER_EMAIL || 'bilal@paperify.com';
  res.render('Welcomepage', {
    userEmail: req.session?.userEmail || null,
    isSuperUser: req.session?.userEmail === superEmail,
    tempUnlimitedUntil: req.session?.tempUnlimitedUntil || null,
    superEmail
  });
});
app.get('/board', (req, res) => res.render('board'));
app.get('/paper', (req, res) => res.render('classes'));
app.get('/group', (req, res) => res.render('groups'));
app.get('/books', (req, res) => res.render('books'));
app.get('/questions', (req, res) => res.render('questions'));
app.get('/pape', (req, res) => res.render('paper-generator'));
app.get('/courses', (req, res) => res.render('Courses'));
app.get('/pricing', (req, res) => res.render('pricing'));

app.listen(PORT, async () => {
  console.log(`Server running at http://localhost:${PORT}`);
  try {
    await initDatabase();
    console.log('Database initialized');
  } catch (err) {
    console.error('Database failed:', err);
  }
});
