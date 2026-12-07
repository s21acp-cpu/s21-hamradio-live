# S21 HamRadio Live

**Operator:** S21ACP  
**Hosting:** Netlify অথবা GitHub Pages  
**কোডিং / Build command:** প্রয়োজন নেই। এটি HTML, CSS ও JavaScript দিয়ে তৈরি Static Website।

## ওয়েবসাইটে যা আছে

- Live DX Cluster, POTA এবং SOTA spots
- Callsign, Spotter, Reference, Band, Mode ও Comment দিয়ে Search
- Band এবং Mode Filter
- পছন্দের Callsign Favorites হিসেবে সংরক্ষণ
- UTC, China (UTC+8) এবং Bangladesh (UTC+6) Clock
- NOAA থেকে Solar Flux (SFI), Planetary Kp, A-index এবং Geomagnetic Storm Scale
- Contest Calendar ও DXpedition-এর নির্ভরযোগ্য ওয়েবসাইটের লিংক
- QRZ Callsign Lookup
- PSK Reporter, Reverse Beacon এবং DX Watch-এর Quick Links
- মোবাইল ও কম্পিউটারে Responsive Design
- PWA: মোবাইল/কম্পিউটারে App হিসেবে Install
- Dark ও Light Theme

## GitHub-এ আপলোড করার নিয়ম

### ধাপ ১: ZIP ফাইল Extract করুন

1. `S21-HamRadio-Live-GitHub-Source.zip` ফাইলটি Download করুন।
2. কম্পিউটারে ZIP ফাইলের ওপর Right-click করুন।
3. **Extract All** নির্বাচন করুন।
4. Extract করা `s21-hamradio-live` ফোল্ডার খুলুন।

ফোল্ডারের ভেতরে `index.html`, `assets` ফোল্ডার, `README.md`, `sw.js` ইত্যাদি দেখতে পাবেন।

### ধাপ ২: GitHub Repository তৈরি করুন

1. [https://github.com](https://github.com) খুলে Sign in করুন।
2. উপরে ডানদিকে `+` চিহ্নে ক্লিক করুন।
3. **New repository** নির্বাচন করুন।
4. Repository name লিখুন: `s21-hamradio-live`
5. Public নির্বাচন করতে পারেন।
6. **Create repository** ক্লিক করুন।

### ধাপ ৩: ওয়েবসাইটের ফাইল Upload করুন

1. নতুন Repository-তে **Add file → Upload files** ক্লিক করুন।
2. কম্পিউটারে Extract করা `s21-hamradio-live` ফোল্ডার খুলুন।
3. ওই ফোল্ডারের ভেতরের সব ফাইল ও `assets` ফোল্ডার নির্বাচন করুন।
4. GitHub-এর Upload area-তে Drag & Drop করুন।
5. নিচে গিয়ে **Commit changes** ক্লিক করুন।

**বিশেষভাবে খেয়াল রাখবেন:** ZIP ফাইলটি সরাসরি Upload করবেন না। Extract করা সব ফাইল Upload করবেন। `index.html` অবশ্যই Repository-র প্রথম/root স্তরে থাকতে হবে। `assets` ফোল্ডারটিও Upload করতে হবে।

### ধাপ ৪: Netlify দিয়ে Website Live করুন

1. [https://app.netlify.com](https://app.netlify.com) খুলুন।
2. Sign up / Sign in করুন।
3. **Add new project → Import an existing project** নির্বাচন করুন।
4. **GitHub** নির্বাচন করে প্রয়োজন হলে অনুমতি দিন।
5. `s21-hamradio-live` Repository নির্বাচন করুন।
6. Build command খালি রাখুন।
7. Publish directory-তে একটি ডট লিখুন: `.`
8. **Deploy** ক্লিক করুন।

Deploy শেষ হলে Netlify আপনাকে একটি Website URL দেবে, যেমন `your-site-name.netlify.app`। Netlify Site settings থেকে নাম পরিবর্তন করা যায়, যদি নামটি খালি থাকে।

## বিকল্প: GitHub Pages দিয়ে চালু করা

1. GitHub Repository খুলুন।
2. **Settings → Pages** এ যান।
3. Build and deployment-এর নিচে **Deploy from a branch** নির্বাচন করুন।
4. Branch: `main` এবং Folder: `/ (root)` নির্বাচন করুন।
5. **Save** ক্লিক করুন।

## লাইভ ডেটা কোথা থেকে আসে?

### DX Cluster, POTA ও SOTA

SpottedHam-এর Public JSON Feed:

`https://www.spottedham.com/api/v1/spots?source=cluster,pota,sota&limit=200`

- API key ছাড়াই ব্যবহার করা যায়।
- ওয়েবসাইট প্রতি ৬০ সেকেন্ডে একবার নতুন Spot চেক করে।
- SpottedHam-এর no-key rate limit প্রতি visitor IP-তে প্রতি মিনিটে ৫টি Request। তাই Refresh interval ৬০ সেকেন্ড রাখা হয়েছে।
- Spot Table-এর নিচে SpottedHam-এর Credit দেওয়া আছে এবং Callsign-এ ক্লিক করলে সংশ্লিষ্ট Spot Page খুলবে।

### Solar & Space Weather

NOAA Space Weather Prediction Center:

- Planetary K-index: `https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json`
- Solar Flux: `https://services.swpc.noaa.gov/products/summary/10cm-flux.json`
- NOAA Scales: `https://services.swpc.noaa.gov/products/noaa-scales.json`

Solar Data প্রতি ৫ মিনিটে Refresh হয়। Solar & Propagation প্যানেলে NOAA-এর Credit দেওয়া আছে।

## গুরুত্বপূর্ণ সীমাবদ্ধতা

- এটি সম্পূর্ণ Static Website। আলাদা Server, Database, API Key বা Paid Hosting ছাড়াই শুরু করা যাবে।
- Live Spot ও NOAA Data দেখার জন্য Internet Connection প্রয়োজন।
- কোনো Data Provider সাময়িকভাবে বন্ধ থাকলে ওয়েবসাইটে Unavailable Message দেখাবে। ভুয়া Sample Spot দেখাবে না।
- Favorites এবং Theme পছন্দ শুধু ব্যবহারকারীর নিজের Browser-এ সংরক্ষিত হয়। অন্য Device-এ Sync হবে না।
- Contest ও DXpedition Tab-এ মূল Publisher-এর Calendar/News-এর লিংক দেওয়া আছে। এই সংস্করণে তাদের Event Data কপি করে Live Calendar হিসেবে দেখানো হচ্ছে না।
- PWA-তে ওয়েবসাইটের মূল ফাইল Offline-এ খোলা যেতে পারে, কিন্তু Live Spot ও Solar Data-এর জন্য Internet লাগবে।
- ভবিষ্যতে ওয়েবসাইটে অনেক Visitor এলে API Provider-এর বর্তমান Terms ও Rate Limit পুনরায় যাচাই করতে হবে।

## ফাইলের তালিকা

```text
s21-hamradio-live/
├── index.html
├── README.md
├── START-HERE-BN.md
├── manifest.webmanifest
├── sw.js
├── netlify.toml
├── .nojekyll
└── assets/
    ├── app.js
    ├── styles.css
    ├── favicon.svg
    ├── icon-192.png
    └── icon-512.png
```
