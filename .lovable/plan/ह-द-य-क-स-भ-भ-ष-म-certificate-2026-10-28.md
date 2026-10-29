# हिंदी या किसी भी भाषा में certificate

## आज क्या है
- Certificate designer में "Certificate language" है, पर यह **केवल नाम** के लिए है: English / English + दूसरी भाषा / केवल दूसरी भाषा।
- सूची upload करते समय नाम अपने-आप दूसरी भाषा में लिखे जाते हैं; हर नाम roster में सुधारा जा सकता है।
- Title, body, role वाला वाक्य, तारीख, signatory के नाम और पद — ये सब अभी English में ही बनते हैं।
- हिंदी, बांग्ला, तमिल आदि के fonts पहले से लगे हैं।

## नया तरीका — एक ही सवाल: "Certificate किस भाषा में?"
Step 1 (Content & logos) में सबसे ऊपर एक चुनाव:
- **English**
- **हिन्दी** (या organization की कोई दूसरी भाषा)
- **दोनों (द्विभाषी)** — ऊपर हिंदी, नीचे English या उल्टा

भाषाओं की सूची organization/event की भाषाओं से आएगी — कहीं भी पहले से तय नहीं होगी।

## इस चुनाव से अपने-आप क्या बदलेगा
1. **Title / subtitle / body** — उसी भाषा के तैयार वाक्य, जैसे "सहभागिता प्रमाण-पत्र", "प्रमाणित किया जाता है कि … ने … में सहभागिता की।" आयोजक इन्हें बदल भी सकता है।
2. **Role वाला वाक्य** (participant, presenter, speaker, winner) — हर role का हिंदी रूप भी, ताकि एक ही common certificate सबके लिए सही बोले।
3. **Event का नाम, organization, venue** — Settings में हिंदी नाम का एक वैकल्पिक खाना; खाली हो तो English वाला ही रहेगा (अपने-आप translate नहीं होगा)।
4. **तारीख** — हिंदी में "15 अक्टूबर 2026" जैसी।
5. **व्यक्ति का नाम** —
   - Registration form पर "अपना नाम हिंदी में (वैकल्पिक)"।
   - न लिखा हो तो पहले की तरह अपने-आप लिखा जाएगा; आयोजक roster में सुधार सकेगा।
   - Certificate बनने से पहले छोटी सूची: "इन 12 लोगों के हिंदी नाम जाँच लें"।
6. **Signatures** — Settings में हर व्यक्ति के नाम/पद का हिंदी रूप भी (वैकल्पिक)।
7. **Font** — चुनी भाषा के अनुसार सुंदर font अपने-आप (हिंदी: Rozha One title, Noto Serif Devanagari body); Step 2 में बदल सकते हैं।
8. **Verification page और download** — वही भाषा दिखेगी जो certificate पर है; QR और certificate ID नहीं बदलेंगे।

## नियम
- कोई भी लिखा हुआ text अपने-आप translate नहीं होगा — केवल तैयार वाक्य और नाम का लिप्यंतरण, वह भी सुधारने लायक।
- Arabic/Urdu जैसी दाएँ से बाएँ लिखी जाने वाली भाषाएँ सही दिशा में छपेंगी।
- पुराने certificates जैसे हैं वैसे ही रहेंगे (default English)।
- अभी एक common certificate; आगे एक event में कई certificates (जैसे एक हिंदी, एक English) बन सकेंगे।

## चरण
1. भाषा चुनाव + हिंदी तैयार वाक्य, role वाक्य, हिंदी तारीख, font (सबसे ज़्यादा असर)।
2. Event/organization/signatory के हिंदी नाम वाले खाने।
3. Registration पर हिंदी नाम + "नाम जाँचें" सूची।
4. बाकी भाषाओं (मराठी, बांग्ला, तमिल…) के तैयार वाक्य जोड़ना — ढाँचा वही रहेगा।

## Technical details
- `certificate-template.ts` layout में `certLanguage` (code) + `bilingual` mode; मौजूदा `nameMode/nameLanguage` को इसी से जोड़ना, पुराने layouts के लिए default `en`।
- नया `src/lib/certificate-phrases.ts`: भाषा-wise heading/subtitle/body templates; `buildCertificateText` और `roleCitation` में `lang` parameter; renderer/download/batch print तीनों एक ही function से।
- तारीख `Intl.DateTimeFormat(lang)`।
- `events.event_page_content.title_local`, `organizations.name_local`, signatory में `nameLocal/titleLocal` (jsonb में, migration केवल organizations के लिए)।
- Registration में `participant_name_local` (column पहले से है) भरना; renderer में RTL के लिए `ctx.direction`।
- Tests: हिंदी तारीख, हर role का हिंदी वाक्य, खाली local नाम पर English fallback।
