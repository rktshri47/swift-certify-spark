# Event Settings को साफ़ करना + बेकार tabs छिपाना

## 1. Abstract & Paper भाग — बाकी भागों जैसा
- यह भाग अब ऊपर के बाकी हिस्सों जैसा ही खुलने-बंद होने वाला बनेगा: वही तीर, वही दाईं ओर "On / Off" निशान, वही spacing।
- अपने-आप बार-बार नहीं खुलेगा। केवल "Open all" दबाने पर या कोई ज़रूरी चीज़ (जैसे last date) छूटने पर खुलेगा।
- नए event में यह पहले से **Off** रहेगा (अभी भी off है, वही बना रहेगा)।

## 2. Signatures भाग — Co-hosts जैसा, और ऊपर
- "Signatures for certificates" अब Co-hosts and sponsors के ठीक नीचे, उसी तरह के खुलने-बंद होने वाले भाग में आएगा।
- हर व्यक्ति की एक पंक्ति: बाईं ओर signature की तस्वीर (क्लिक करके बदलें), फिर **नाम** और **पद/profile** के text box — सीधे editable, spelling ठीक कर सकें।
- "Add" से नई खाली पंक्ति जुड़ेगी; signature upload पर पहले की तरह background हटेगा और crop का option मिलेगा।
- बदलाव "Save event" दबाने पर ही, बाकी सब के साथ, save होंगे (अलग save बटन नहीं)।

## 3. सबसे नीचे एक ही पट्टी — Status + Save
- अलग "Event status" box हटेगा। सबसे नीचे की चिपकी पट्टी में एक ही line में: **Public पर दिखे** · **Registration खुला** (छोटे switch) · **Save event** · **View page**। मोबाइल पर ये अपने-आप दो line में आ जाएँगे।
- "Event finished" switch और "Mark event completed and notify attendees" बटन — दोनों की जगह **एक ही बटन**: **"Event पूरा करें"**।
  - दबाने पर पुष्टि खुलेगी: registration बंद होगा, certificates खुल जाएँगे, और एक tick "उपस्थित लोगों को email भेजें" (default ticked)।
  - पूरा होने के बाद बटन बदलकर दिखेगा: "पूरा हो चुका ✓" + छोटा विकल्प "बचे लोगों को email भेजें" और "फिर से खोलें"।
- इस तरह confusion खत्म: एक काम, एक बटन।

## 4. Hub के tabs अपने-आप छिपें
- **Papers tab**: तभी दिखेगा जब इस event में abstract लेना On हो। Off होने पर छिप जाएगा।
- **Accounts tab**: तभी दिखेगा जब event paid हो, या पहले कभी कोई पैसा आया हो (ताकि पुराना हिसाब गायब न हो)।
- अगर कोई छिपे tab पर था और setting बदल दी, तो वह अपने-आप Overview पर आ जाएगा।
- नए event में fee पहले से **Free (₹0)** और papers **Off** रहेंगे — ज़रूरत हो तो Settings में On करें, tab तुरंत दिख जाएगा।

**मेरी राय:** यह सही दिशा है — छोटे/free कार्यक्रम वाले आयोजक को सिर्फ़ ज़रूरी चीज़ें दिखेंगी। बस एक सावधानी: पैसा आ चुका हो तो Accounts कभी न छिपे, यह नियम रखा है।

## 5. हिंदी / दूसरी भाषा में certificate (योजना, अभी बनाना नहीं)
- अभी Certificate designer में "Certificate language" पहले से है: English / English + दूसरी भाषा / केवल दूसरी भाषा — यह नाम के लिए है।
- अगले चरण की योजना:
  1. **भाषा चुनें** (event की भाषाओं में से) — Title, Subtitle, Body उसी भाषा में अपने-आप बनें (हिंदी के तैयार वाक्य, जैसे "प्रमाणित किया जाता है कि…")।
  2. **नाम**: registration पर व्यक्ति अपना नाम हिंदी में भी लिख सके; न लिखा हो तो सूची upload करते समय अपने-आप लिप्यंतरण, जिसे आयोजक सुधार सके।
  3. **Signatures/पद** भी दोनों भाषाओं में रखने का option।
  4. हिंदी के लिए सुंदर font (जैसे Rozha One, Tiro Devanagari) — print/PDF में सही दिखें।
- इस पर आपकी मंज़ूरी मिलने पर इसे अलग चरण में बनाएँगे।

## Technical details
- `PaperSettingsSection` (PapersPanel.tsx) को EventEditor के `Fold` जैसा बनाना; `open={s.enabled||enabled}` हटाना; onInvalid/validation पर ही खोलना।
- `SignatoryVault` को EventEditor के अंदर `Fold` में, PartnersEditor के बाद render करना; inline editable rows; `useRegisterExtraSave` से `saveOrgSignatories` चलाना; hub route से अलग render हटाना।
- Sticky bar में `isPublished`/`isRegistrationOpen` switches; `isCompleted` toggle हटाकर `completeEventAndNotify` में `notify` flag और reopen विकल्प (saveEvent से isCompleted=false)।
- hub.$eventId.tsx: tabs को `d.event.is_paid || revenue>0` और paper settings `enabled` से filter; छिपे tab पर `setTab("overview")`; settings save पर hub query invalidate।
