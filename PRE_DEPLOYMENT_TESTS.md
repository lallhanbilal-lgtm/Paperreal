# 🧪 PRE-DEPLOYMENT TEST SCRIPT

## Run these tests BEFORE deploying to Railway

### 1. Environment Variables Test
```bash
# Check if secrets are set
echo $SESSION_SECRET
echo $PAYMENT_SECRET
echo $NODE_ENV
echo $SUPERUSER_EMAIL

# Should NOT be empty or default values
```

### 2. Database Initialization Test
```bash
# Start server
node index.js

# Check console output:
# ✅ "Database initialized"
# ❌ "Database failed"
```

### 3. Guest Demo Test (4 papers)
```bash
# Open browser: http://localhost:3000
# Don't login
# Generate 4 papers
# 5th paper should show "limit reached"
```

### 4. User Registration Test
```bash
# Register new user
# Check console: referral code generated
# Login with credentials
# Verify session works
```

### 5. Referral Code Test
```bash
# User A: Get referral code from /api/referral/status
# User B: Register with User A's code
# User B: Pay for plan
# User A: Check /api/referral/status
# Should show: paidReferrals: 1/10
```

### 6. Payment Flow Test
```bash
# Select plan
# Check pricing: 450/800/1200
# Check discount: 400/750/1150
# Payment link opens
# Enter code (6+ chars)
# Subscription activates
# Check /api/user/subscription
```

### 7. Subscription Access Test
```bash
# After payment
# Generate papers
# Should be unlimited (or 30 for monthly_specific)
# Check expiry date correct
```

### 8. Referral Unlock Test
```bash
# Create 10 test users
# Each pays with User A's referral code
# User A: Check /api/referral/status
# Should show: unlocked: true
# User A: Generate papers
# Should be unlimited
```

### 9. API Endpoints Test
```bash
# Test all endpoints:
curl http://localhost:3000/api/data/punjab
curl http://localhost:3000/api/books/all
curl http://localhost:3000/api/subjects/punjab/11/science
curl http://localhost:3000/api/chapters/punjab/11/Biology
```

### 10. Database Persistence Test
```bash
# Create user and pay
# Stop server: Ctrl+C
# Start server: node index.js
# Login with same user
# Subscription should still be active
```

## ✅ All Tests Pass?

If YES → Deploy to Railway
If NO → Fix issues first

## 🚀 Deploy Command

```bash
git add .
git commit -m "Production ready"
git push origin main
```

## 📋 Railway Environment Variables

Set these in Railway Dashboard:

```
SESSION_SECRET=<your_generated_secret>
PAYMENT_SECRET=<your_generated_secret>
NODE_ENV=production
SUPERUSER_EMAIL=your_email@example.com
```

## 🎯 Expected Results

### Guest Users:
- 4 free papers
- Then show upgrade prompt

### Registered Users:
- 15 free papers
- Referral code generated
- Can apply others' codes

### Paid Users:
- Instant activation
- Access based on plan
- Expiry enforced

### Referral System:
- Tracks paid referrals
- Unlocks at 10 referrals
- Shows progress in UI

## 🐛 Common Issues

### Database not initializing:
```bash
# Check data directory exists
ls -la data/
# Should see paperify.db
```

### Session not persisting:
```bash
# Check SESSION_SECRET is set
# Check cookie settings in browser
```

### Payment not activating:
```bash
# Check payment link signature
# Check database has payment_links table
# Check subscription created
```

### Referral not tracking:
```bash
# Check referrals table exists
# Check paid_referral_users JSON array
# Check updateReferral function
```

## ✨ Success Indicators

- ✅ Database file created
- ✅ Users can register
- ✅ Referral codes generated
- ✅ Payments activate instantly
- ✅ Subscriptions expire correctly
- ✅ Referral tracking works
- ✅ Demo limits enforced
- ✅ Data persists after restart

## 🎉 Ready to Deploy!

All tests passed? Deploy with confidence! 🚀
