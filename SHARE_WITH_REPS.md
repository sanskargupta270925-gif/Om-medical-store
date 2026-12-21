# Om Medical Store — अपने रिप्रेज़ेंटेटिव्स के साथ कैसे शेयर करें (Free)

## 1. डिफ़ॉल्ट लॉगिन आईडी और पासवर्ड
ऐप खोलते ही अब **Login ID / Phone + Password** माँगा जाएगा:

| रोल | नाम | Login ID | Phone | शुरुआती Password |
|---|---|---|---|---|
| **Owner** | Om Medical Owner | `owner` | `9820011223` | `owner123` |
| **Rep** | Rajesh Kumar | `rajesh` | `9811122334` | `rep123` |
| **Rep** | Amit Verma | `amit` | `9822233445` | `rep123` |
| **Rep** | Priya Sharma | `priya` | `9833344556` | `rep123` |

### पासवर्ड बदलना और नया Rep जोड़ना
- **Owner पासवर्ड बदलें:** `Owner` से लॉगिन करें → **Settings** → **Owner Login & Password**।
- **नया Rep या पासवर्ड सेट करें:** `Owner` से लॉगिन करें → **Reps** → **+ Add Representative** (या **Edit / Password**)।
- **डेमो बॉक्स छिपाएँ:** `Settings` → *"Show demo Login IDs hint on Login screen"* अनचेक कर दें।

---

## 2. सरल रोज़ाना वर्कफ़्लो (Marg ERP के साथ)
1. **Owner** दवाइयाँ, स्टॉक (Qty) और रेट (`Medicines` टैब में) अपडेट रखता है।
2. **Rep** (या Owner) लॉगिन करके पार्टनर स्टोर के ऑर्डर बुक करता है।
3. **Owner** को `Orders` में नए ऑर्डर दिखते हैं → **Accept Order** दबाएँ।
4. Accept करते ही **Marg-Ready Order Slip** खुल जाएगी (Batch, Exp, Qty+Free, MRP, PTR Rate, GST%, DL No., GSTIN के साथ)।
5. **Print / Save PDF** पर क्लिक करके **Save as PDF** चुनें या प्रिंट करें — और उसे देखकर **Marg ERP** में तुरंत बिल चढ़ा दें!

---

## 3. फ़ोन पर रिप्रेज़ेंटेटिव को भेजना (100% मुफ़्त)
> **ज़रूरी जानकारी:** अभी यह ऐप डेटा आपके **एक ही ब्राउज़र (`localStorage`)** में सेव करता है। अलग-अलग फ़ोन पर **एक ही लाइव डेटाबेस** शेयर करने के लिए इन 2 मुफ़्त स्टेप्स की ज़रूरत होती है:
1. **फ्री होस्टिंग (Netlify / GitHub Pages):** `om-medical-store` फ़ोल्डर को https://app.netlify.com/drop पर ड्रैग-ड्रॉप करके 1 मिनट में एक फ्री वेब लिंक पाएँ — यही लिंक रिप्रेज़ेंटेटिव को भेजें।
2. **फ्री लाइव डेटाबेस (Supabase):** जब आप चाहें, इसी फ़ोल्डर में मौजूद `schema.sql` को फ्री **Supabase** प्रोजेक्ट में चलाकर हम ऐप को लाइव कनेक्ट कर देंगे, ताकि सारे रिप्रेज़ेंटेटिव के ऑर्डर सीधे आपके Owner डैशबोर्ड पर उसी सेकंड दिखें।
