# 📚 My Reading Library (Version 2.0)

## 1. Project Introduction

**My Reading Library (v2.0)** एक **Offline-first Personal Digital Book Library** वेब एप्लिकेशन है, जिसे **Android Mobile, Android Tablet और Desktop Browser** पर आसानी से चलाने के लिए बनाया गया है।

इस ऐप की मदद से आप अपनी किताबों का पूरा रिकॉर्ड रख सकते हैं, **PDF, EPUB, TXT और Markdown (.md)** ई-बुक्स सीधे ब्राउज़र में पढ़ सकते हैं, अपनी दैनिक पढ़ाई का समय और स्ट्रीक ट्रैक कर सकते हैं, और **Google Drive Cloud Sync** के ज़रिए अपनी लाइब्रेरी को अपने Android मोबाइल और टैबलेट के बीच सुरक्षित रूप से सिंक कर सकते हैं।

---

## 2. Main Features

- **Book Library Management:** किताब जोड़ें, सभी जानकारी संपादित (Edit) करें, स्थिति बदलें (`पढ़ना बाकी`, `पढ़ रहे हैं`, `पूरी हुई`), और किताब हटाएँ।
- **Search & Filters:** किताब, लेखक, श्रेणी या फ़ाइल नाम से तुरंत खोजें; स्थिति और फ़ॉर्मेट (`केवल ई-बुक फ़ाइलें`) के अनुसार फ़िल्टर करें।
- **Book Covers:** इंटरनेट होने पर **Open Library API** से ऑटोमैटिक कवर खोज, मैनुअल Cover URL, और डिवाइस से कस्टम कवर इमेज अपलोड (IndexedDB में सेव)।
- **Advanced PDF.js Reader:**
  - Crisp canvas rendering + selectable text layer
  - **Zoom In (`🔍+`), Zoom Out (`🔍-`), और Fit to Screen (`फ़िट`)**
  - **Previous / Next Page**, सीधे **Page Number Jump**, और Total Pages डिस्प्ले
  - **In-PDF Text Search** और मैच **Highlight**
  - **PDF Bookmarks** (कस्टम लेबल के साथ पेज सेव करें और सूची से खोलें)
  - **Auto-Save & Resume:** अंतिम पढ़ा गया PDF पेज और ज़ूम अपने-आप सेव होता है
- **EPUB, TXT और Markdown Reader:**
  - बिना किसी बाहरी लाइब्रेरी के ऑफ़लाइन **EPUB** अध्याय (Chapters) रीडर
  - **Markdown (.md)** फ़ॉर्मेटेड व्यू और **TXT** प्लेन टेक्स्ट व्यू
  - Font Size (`A-` / `A+`), 3 Reading Themes (`सफ़ेद`, `सेपिया`, `डार्क`), और अंतिम पढ़ी जगह से Resume
- **Notes & Highlights:** हर किताब के लिए मुख्य नोट्स और पेज नंबर के साथ तारीख़-वार **Highlights / सीख** सेव करने की सुविधा।
- **Personal Reading Dashboard & Analytics:**
  - कुल किताबें, पूरी हुईं, अभी पढ़ रहे हैं, और बाकी किताबों के कार्ड
  - कुल पढ़ाई समय, कुल पढ़े पेज, **Daily Reading Streak** (वर्तमान व सर्वश्रेष्ठ), और आज की पढ़ाई
  - **Daily Reading Goal** (दैनिक मिनट और वैकल्पिक पेज लक्ष्य) + प्रगति बार
  - **Weekly Reading Activity Chart** (पिछले 7 दिनों का रिस्पॉन्सिव SVG बार चार्ट)
  - **Monthly Statistics** (सक्रिय दिन, मासिक समय/पेज, पिछले महीने से तुलना)
  - **Category-wise Book Stats** और **Individual Book Progress**
- **Daily Reading Tracker & History:** रोज़ाना किस किताब को कितने मिनट और कितने पेज पढ़ा, उसका रिकॉर्ड (किताब के पेज अपने-आप अपडेट करने के विकल्प और बुक-फ़िल्टर सहित)।
- **Backup & Restore (JSON + Full ZIP):**
  - हल्का **JSON बैकअप** एक्सपोर्ट/इम्पोर्ट (`Merge` या `Replace` विकल्प के साथ)
  - **पूरा डेटा + ई-बुक फ़ाइलें + कस्टम कवर** एक साथ **ZIP फ़ाइल** में डाउनलोड और वापस इम्पोर्ट (Restore) करने की सुविधा
- **Google Drive Cloud Sync:**
  - **Google OAuth 2.0** सुरक्षित साइन-इन और **Disconnect**
  - किताबें, प्रोग्रेस, नोट्स, हाइलाइट्स, PDF बुकमार्क, रीडिंग हिस्ट्री, लक्ष्य, कस्टम कवर और वास्तविक PDF/EPUB/TXT फ़ाइलों का **Two-Way Sync**
  - **Conflict Resolution Modal** और **Auto-Sync** विकल्प
  - सिंक से पहले **Pre-Sync Recovery Snapshot**

---

## 3. Technology Used

- **Frontend:** HTML5, CSS3 (Responsive Grid/Flexbox), Vanilla JavaScript (ES6+) — कोई भारी फ्रेमवर्क या बिल्ड टूल नहीं।
- **Local Data Storage:**
  - `localStorage` — किताबों का मेटाडेटा, रीडिंग सेशन्स, दैनिक लक्ष्य, रीडर थीम, और Google Drive सिंक मेटाडेटा।
  - `IndexedDB` (`MyReadingLibraryDB`) — बड़ी ई-बुक फ़ाइलें (`files` store) और कस्टम कवर इमेज (`covers` store)।
- **PDF Rendering:** **PDF.js v3.11.174** (CDN से ऑन-डिमांड लोड + Same-Origin Blob Worker)।
- **EPUB & ZIP Engine:** शुद्ध JavaScript में लिखा **ZIP Central Directory Parser** (`DecompressionStream` के साथ) और **CRC-32 Stored ZIP Builder**।
- **Book Covers:** **Open Library Search & Covers API**।
- **Cloud Auth & Sync:** **Google Identity Services (GIS)** OAuth 2.0 Token Model + **Google Drive API v3** (`drive.file` scope)।
- **PWA Support:** `manifest.webmanifest` और `icon.svg`।

---

## 4. Project Files Structure

एक ही फ़ोल्डर में ये सभी 6 फाइलें साथ में होनी चाहिए:

```text
my-reading-library-v2/
├── index.html             # मुख्य HTML संरचना और Modals (Reader, Edit, Highlights, Bookmarks, Conflicts)
├── styles.css             # मोबाइल, Android टैबलेट और डेस्कटॉप के लिए रिस्पॉन्सिव CSS
├── app.js                 # पूरा एप्लिकेशन लॉजिक, IndexedDB, PDF.js/EPUB रीडर, Dashboard, ZIP, और Google Drive Sync
├── manifest.webmanifest   # PWA इंस्टॉलेशन कॉन्फ़िगरेशन
├── icon.svg               # Navy Blue & Golden खुली किताब वाला SVG ऐप आइकन
└── README.md              # सेटअप, होस्टिंग और उपयोग गाइड