# ✅ FINAL TESTING CHECKLIST

## Test everything before going live!

### 🔐 AUTHENTICATION TESTS

- [ ] **Register new user**
  - Go to homepage
  - Click "Sign Up"
  - Fill form and submit
  - Should redirect to homepage

- [ ] **Login existing user**
  - Click "Login"
  - Enter credentials
  - Should show user email in navbar

- [ ] **Logout**
  - Click logout button
  - Should redirect to homepage
  - Session should be cleared

---

### 💳 PAYMENT TESTS

#### Test 1: Short Term Plan (PKR 650)
- [ ] Select "Short Term" plan
- [ ] Should show login modal if not logged in
- [ ] Login and try again
- [ ] Fill payment form:
  - Transaction ID: 12345678901 (11 digits)
  - Payment Number: 03448007154
  - Upload screenshot
- [ ] Submit payment
- [ ] Should show success message
- [ ] Check `data/payments.json` - payment should be there
- [ ] Status should be "approved" (auto-approval)
- [ ] Expiry date should be 14 days from now

#### Test 2: Monthly Plan (PKR 900)
- [ ] Select "Monthly" plan
- [ ] Should show book selection modal
- [ ] Select 2 books (e.g., Biology, Chemistry)
- [ ] Fill payment form:
  - Transaction ID: 98765432109 (different from test 1)
  - Payment Number: 03448007154
  - Upload screenshot
- [ ] Submit payment
- [ ] Check payment saved with selected books
- [ ] Expiry date should be 30 days from now

#### Test 3: Ultimate Plan (PKR 1300)
- [ ] Select "Ultimate" plan
- [ ] Should NOT show book selection
- [ ] Fill payment form
- [ ] Submit payment
- [ ] Check payment saved
- [ ] Expiry date should be 30 days from now

#### Test 4: Duplicate Transaction ID
- [ ] Try to submit payment with same Transaction ID
- [ ] Should show error: "Transaction ID already used"
- [ ] Payment should NOT be saved

#### Test 5: Invalid Payment Number
- [ ] Try payment with wrong number (e.g., 03001234567)
- [ ] Should show error: "Invalid payment number"

---

### 📚 BOOK ACCESS TESTS

#### Test 1: Short Term Plan (All Books)
- [ ] Login with Short Term subscription
- [ ] Go to /books page
- [ ] Should see ALL available books
- [ ] Can select any book
- [ ] Can generate unlimited papers

#### Test 2: Monthly Plan (2 Books Only)
- [ ] Login with Monthly subscription
- [ ] Go to /books page
- [ ] Should see ONLY 2 selected books
- [ ] Other books should be hidden
- [ ] Can generate 30 papers per book

#### Test 3: Ultimate Plan (All Books)
- [ ] Login with Ultimate subscription
- [ ] Go to /books page
- [ ] Should see ALL available books
- [ ] Can generate unlimited papers

#### Test 4: No Subscription (Demo Mode)
- [ ] Login without any payment
- [ ] Should see all books
- [ ] Can generate only 3 papers total
- [ ] After 3 papers, should show upgrade prompt

---

### ⏰ EXPIRY DATE TESTS

#### Test 1: Active Subscription
- [ ] Login with active subscription
- [ ] Check subscription status API
- [ ] Should show days remaining
- [ ] Should have access to features

#### Test 2: Expired Subscription
- [ ] Manually change expiry date to yesterday in payments.json
- [ ] Login with that account
- [ ] Should NOT have subscription access
- [ ] Should fall back to demo mode (3 papers)
- [ ] Should show "Subscription expired" message

#### Test 3: Multiple Subscriptions
- [ ] User has 2 payments (1 expired, 1 active)
- [ ] Should use the active one
- [ ] Should ignore expired one

---

### 👨‍💼 ADMIN PANEL TESTS

- [ ] **Access Control**
  - Try accessing /admin/payments without login
  - Should redirect to homepage
  - Login with non-admin email
  - Should redirect to homepage
  - Login with admin email
  - Should show admin panel

- [ ] **View Payments**
  - Should see all payments
  - Should show pending count
  - Should show approved count
  - Should show total revenue

- [ ] **Approve Payment**
  - Click "Approve" on pending payment
  - Should change status to "approved"
  - Should add approval timestamp
  - User should get instant access

- [ ] **Reject Payment**
  - Click "Reject" on pending payment
  - Should change status to "rejected"
  - User should NOT get access

- [ ] **View Screenshot**
  - Click "View Screenshot" button
  - Should open image in new tab
  - Image should be visible

---

### 🎯 PAPER GENERATION TESTS

#### Test 1: With Active Subscription
- [ ] Login with active subscription
- [ ] Select board, class, group
- [ ] Select book (should only see allowed books)
- [ ] Select chapters
- [ ] Configure questions
- [ ] Generate paper
- [ ] Should work without demo limit

#### Test 2: Demo Mode
- [ ] Login without subscription
- [ ] Generate 1st paper → Should work
- [ ] Generate 2nd paper → Should work
- [ ] Generate 3rd paper → Should work
- [ ] Try 4th paper → Should show upgrade prompt

#### Test 3: Monthly Plan Limits
- [ ] Login with Monthly plan (PKR 900)
- [ ] Generate 30 papers for Book 1 → Should work
- [ ] Try 31st paper for Book 1 → Should show limit reached
- [ ] Generate papers for Book 2 → Should work (separate limit)

---

### 🔒 SECURITY TESTS

- [ ] **SQL Injection**
  - Try entering `'; DROP TABLE users; --` in forms
  - Should be sanitized/blocked

- [ ] **XSS Attack**
  - Try entering `<script>alert('XSS')</script>` in forms
  - Should be escaped/sanitized

- [ ] **Session Hijacking**
  - Copy session cookie
  - Try using in different browser
  - Should not work or expire quickly

- [ ] **File Upload**
  - Try uploading .exe file as screenshot
  - Should be rejected (only images allowed)
  - Try uploading 10MB image
  - Should be rejected (5MB limit)

---

### 📱 MOBILE TESTS

- [ ] Open website on mobile phone
- [ ] All pages should be responsive
- [ ] Payment form should work
- [ ] Book selection should work
- [ ] Paper generation should work

---

### 🌐 BROWSER TESTS

Test on:
- [ ] Google Chrome
- [ ] Mozilla Firefox
- [ ] Microsoft Edge
- [ ] Safari (if available)

---

### 💾 DATA BACKUP TESTS

- [ ] Backup payments.json
- [ ] Delete original
- [ ] Restore from backup
- [ ] Verify data is intact

---

### 📊 PERFORMANCE TESTS

- [ ] Load homepage → Should load in < 2 seconds
- [ ] Load books page → Should load in < 3 seconds
- [ ] Generate paper → Should complete in < 5 seconds
- [ ] Admin panel → Should load in < 2 seconds

---

## 🎯 FINAL CHECKLIST BEFORE LAUNCH

- [ ] All tests above passed
- [ ] Adult has registered payment account (03448007154)
- [ ] Admin email is set correctly in code
- [ ] Server starts without errors
- [ ] Payments.json file exists
- [ ] Uploads folder exists
- [ ] All routes working
- [ ] Security features tested
- [ ] Backup system in place
- [ ] Customer support plan ready

---

## ✅ WHEN ALL TESTS PASS:

**YOU'RE READY TO LAUNCH! 🚀**

1. Start the server: `node index.js`
2. Share website link with customers
3. Monitor admin panel daily
4. Approve payments within 24 hours
5. Provide excellent customer service

---

## 📞 IF SOMETHING FAILS:

1. Check server logs (terminal output)
2. Check browser console (F12)
3. Verify file paths are correct
4. Restart server
5. Clear browser cache
6. Check this checklist again

---

**Good luck! Your payment system is secure and ready! 🎉**
