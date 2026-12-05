const page = (title, body) => `<!doctype html>\n<html lang="ar">\n<head>\n  <meta charset="UTF-8">\n  <title>${title}</title>\n</head>\n<body>\n${body}\n</body>\n</html>`;
const all = (root, selector) => [...root.querySelectorAll(selector)];
const hasText = element => Boolean(element?.textContent.trim());
const linkedLabels = (root, input) => input?.id && all(root,'label').some(label => label.htmlFor === input.id && hasText(label));
const rule = (id, label, target, check, hints) => ({id,label,target,check,hints});

export const lessons = [
  {
    id:1, icon:'</>', label:'الدرس الأول', title:'إنشاء موقع إلكتروني بلغة HTML',
    summary:'تعرّفي على بنية الصفحة، واكتبي العناوين والفقرات.',
    guide:'يتضمن رأس الصفحة عنوان المستند وترميز الأحرف. أما جسم الصفحة فيضم العناوين والفقرات التي يراها الزائر. العناوين لها مستويات من الأول إلى السادس، ويمكن استخدام فاصل الأسطر لبدء سطر جديد داخل النص.',
    tags:['DOCTYPE','html','head','meta','title','body','h1–h6','p','br','lang','charset'],
    practiceGoal:'غيّري العنوان الرئيسي إلى عنوان من اختياركِ، واكتبي فقرة تُعرّف بالاستوديو. قارني بين محتوى الصفحة وعنوان المستند داخل المحرر.',
    practice:page('مرحبًا بكِ في كودرا','  <h1>استوديو كودرا</h1>\n  <h2>ركن الترحيب</h2>\n  <p>هنا نتعلّم البرمجة.<br>وهنا تبدأ التجربة.</p>'),
    room:'باب الاستوديو', story:'توقف باب الاستوديو عن عرض بطاقة الترحيب. أعيدي بناء العنوان والفقرة حتى يظهر مفتاح الباب.',
    goal:'أصلحي بنية الصفحة بحيث يتضمن رأسها عنوانًا للمستند، ويظهر عنوان رئيسي وفقرة ترحيب داخل الصفحة.',
    challenge:page('باب الاستوديو','  <h2>أهلاً بالمبرمجات</h2>\n  <span>استعدي لرحلة كودرا.</span>').replace(/  <title>.*?<\/title>/,'  <!-- عنوان المستند مفقود -->'),
    code:'#HTML_HERO_2027_L1',
    rules:[
      rule('title','عنوان المستند مفقود','<head', (root,html) => /<head\b[^>]*>[\s\S]*?<title\b[^>]*>\s*[^<\s][^<]*<\/title\s*>[\s\S]*?<\/head\s*>/i.test(html), ['راجعي رأس المستند. أين تكتبين النص الذي يظهر في تبويب المتصفح؟','العنصر المطلوب يعطي المستند اسمًا في تبويب المتصفح، ويختلف عن العنوان المرئي داخل الصفحة.','في صفحة مكتبة، يفيد وضع اسم المكتبة ضمن معلومات المستند، بينما توضع عناوين الأقسام في المحتوى المرئي.']),
      rule('heading','مستوى العنوان الرئيسي','<h',root=>hasText(root.querySelector('h1')),['أي مستوى يمثل العنوان الأهم في الصفحة؟','العنصر المطلوب هو أعلى مستوى في تسلسل عناوين الصفحة.','في صفحة الفهرس، يظهر عنوان واحد للموضوع، وتحته عناوين أصغر للأقسام. قارني مستوى العنوانين.']),
      rule('paragraph','فقرة الترحيب','<span',root=>hasText(root.querySelector('p')),['راجعي السطر الذي يعرض نص الترحيب. هل يمثل فقرة مستقلة؟','العنصر المطلوب يجمع مجموعة جمل ضمن كتلة نصية واحدة.','تخيلي صفحة مجلة: يأتي وصف المقال في كتلة منفصلة أسفل عنوانه. طبّقي الفكرة على نص الترحيب.']),
    ],
  },
  {
    id:2,icon:'≡',label:'الدرس الثاني',title:'بنية المحتوى',
    summary:'نظّمي المحتوى بالقوائم والروابط والصور، وتعرّفي على إدراج الفيديو.',
    guide:'رتّبي الخطوات بالتسلسل أو اعرضي عناصر المجموعة دون ترتيب. يحدد الرابط وجهة الانتقال، وتحدد خصائص الوسائط مصدرها ووصف الصورة وأبعادها. جرّبي روابط تنقل داخل الصفحة أثناء تحدي المعرض.',
    tags:['ul','ol','li','a','img','video','href','target','id','src','alt','width','height','poster','controls'],
    practiceGoal:'غيّري ترتيب عناصر القائمة ووصف الصورة، ثم جرّبي الرابط الداخلي. يمكن إضافة معاينة لفيديو تدريبي من زر «جرّبي الفيديو».',
    practice:page('معرض كودرا','  <h1>معرض كودرا</h1>\n  <ol>\n    <li>اختاري الموضوع</li>\n    <li>اكتبي المحتوى</li>\n  </ol>\n  <a href="#gallery">انتقلي إلى المعرض</a>\n  <h2 id="gallery">المعرض</h2>\n  <img src="/codra-logo.png" alt="شعار كودرا" width="240">'),
    room:'مسارات المعرض',story:'تبعثرت خطوات الجولة وتوقف رابط المعرض. رتّبي الطريق وأعيدي بطاقة تعريف الصورة ليظهر مفتاح المعرض.',
    goal:'أصلحي قائمة مرتبة فيها خطوتان، ورابطًا ينقل إلى قسم المعرض، وأضيفي وصفًا نصيًا للصورة.',
    challenge:page('مسارات المعرض','  <h1>معرض الاستوديو</h1>\n  <ul>\n    <li>اختاري المعروض</li>\n    <li>اقرئي الوصف</li>\n  </ul>\n  <a href="#missing">المعرض</a>\n  <h2 id="gallery">المعرض</h2>\n  <img src="/codra-logo.png" width="240">'),
    code:'#HTML_HERO_2027_L2',
    rules:[
      rule('list','نوع القائمة أو عناصرها','<ul',root=>all(root,'ol').some(list=>[...list.children].filter(item=>item.tagName==='LI'&&hasText(item)).length>=2),['هل الخطوات تحتاج ترقيمًا أم علامات نقطية؟','العنصر المطلوب يعرض ترتيبًا مهمًا للخطوات، مع عنصر مستقل لكل خطوة.','وصفة تحضير مشروب تحتاج إلى ترتيب خطواتها. حددي نوع القائمة الذي يناسب الوصفة والجولة معًا.']),
      rule('link','وجهة الرابط الداخلي','<a ',root=>all(root,'a').some(a=>a.getAttribute('href')==='#gallery')&&Boolean(root.querySelector('#gallery')),['قارني وجهة الرابط بمعرّف قسم المعرض. هل يشيران إلى الاسم نفسه؟','الانتقال داخل الصفحة يربط وجهة تبدأ بعلامة المربع بمعرّف موجود في الصفحة.','رابط داخلي لقسم المواعيد يشير إلى اسم المعرّف المكتوب على قسم المواعيد نفسه.']),
      rule('image','الوصف البديل للصورة','<img',root=>all(root,'img').some(img=>img.getAttribute('src')?.trim()&&img.getAttribute('alt')?.trim()),['لو تعذر عرض الصورة، كيف يمكن للقارئة معرفة محتواها؟','هناك خاصية تحمل وصفًا نصيًا للصورة للقارئات ولحالات تعذر عرضها.','يمكن وصف صورة كرة بأنها «كرة قدم على العشب». اكتبي وصفًا مناسبًا لصورة المعرض باستخدام الخاصية المخصصة.']),
    ],
  },
  {
    id:3,icon:'[ ]',label:'الدرس الثالث',title:'إنشاء نموذج بلغة HTML',
    summary:'صمّمي نموذجًا تدريبيًا بالتسميات والحقول وعناصر الاختيار.',
    guide:'يجمع النموذج عناصر الإدخال. توضح التسمية وظيفة الحقل وترتبط بمعرّفه، ويحدد نوع الحقل طريقة إدخال البيانات. جرّبي قيمًا وهمية، فالنماذج داخل المعاينة للتدريب ولا ترسل البيانات.',
    tags:['form','label','input','fieldset','legend','textarea','type','id','for','name','placeholder','text','email','password','radio','checkbox','submit'],
    practiceGoal:'غيّري تسميات الحقول وجرّبي الاختيار في المعاينة. استخدمي قيمًا وهمية فقط. لاحظي اختلاف الحقل النصي عن حقل البريد والاختيار.',
    practice:page('نموذج النادي','  <form>\n    <fieldset>\n      <legend>استطلاع نادي البرمجة</legend>\n      <label for="nickname">اسم تدريبي</label>\n      <input id="nickname" type="text" placeholder="اسم وهمي">\n      <label for="email">بريد تدريبي</label>\n      <input id="email" type="email">\n      <label for="track">مسار HTML</label>\n      <input id="track" name="track" type="radio">\n      <label for="notes">ملاحظات</label>\n      <textarea id="notes"></textarea>\n      <input type="submit" value="إرسال تجريبي">\n    </fieldset>\n  </form>'),
    room:'بطاقة زائرة',story:'وصلت زائرة جديدة لكن نموذج النادي لم يتعرف على الحقول. أعيدي ترتيب البطاقة ليفتح قفل الغرفة.',
    goal:'أصلحي نوع حقل البريد، وارتباط التسمية به، وحقل اختيار المشاركة ليظهر مربع تحديد داخل النموذج.',
    challenge:page('بطاقة زائرة','  <form>\n    <label for="wrong">بريد تدريبي</label>\n    <input id="email" type="text">\n    <label for="join">أرغب في المشاركة</label>\n    <input id="join" type="radio">\n    <input type="submit" value="إرسال تجريبي">\n  </form>'),
    code:'#HTML_HERO_2027_L3',
    rules:[
      rule('email','نوع حقل البريد','id="email"',root=>Boolean(root.querySelector('form input#email[type="email" i]')),['أي نوع من الإدخال يناسب قيمة لها عنوان نطاق؟','غيّري نوع الإدخال المخصص لعناوين البريد حتى يتمكن المتصفح من التحقق من بنيتها.','اختاري نوع الحقل بحسب بياناته. كما يختلف حقل النص عن حقل الاختيار، يملك البريد نوعًا يناسب بنيته.']),
      rule('label','ربط التسمية بالحقل','<label',root=>linkedLabels(root.querySelector('form')??root,root.querySelector('form input#email')),['هل معرّف حقل البريد يطابق القيمة على تسميته؟','الخاصية الموجودة على التسمية تشير إلى معرّف الحقل، كي تتعرف المتصفحات على العلاقة بينهما.','في حقل اسم مستعار معرّفه محدد، يجب أن تشير تسمية الحقل إلى المعرف نفسه.']),
      rule('checkbox','نوع حقل المشاركة','id="join"',root=>Boolean(root.querySelector('form input#join[type="checkbox" i]')),['هل المطلوب خيار واحد من مجموعة، أم مربع يمكن تحديده وإلغاء تحديده؟','اختاري نوع الإدخال المخصص لقرار مستقل يمكن تشغيله وإيقافه.','في نموذج نشاط، يمكن تحديد الاشتراك في الإشعارات وإلغاء تحديده بشكل مستقل عن بقية الحقول.']),
    ],
  },
];

export function assess(lesson, html) {
  const template = document.createElement('template');
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  template.innerHTML = (body ? body[1] : html).replace(/<!--[\s\S]*?(?:-->|$)/g,'');
  return lesson.rules.filter(rule => !rule.check(template.content, html.replace(/<!--[\s\S]*?(?:-->|$)/g,'')));
}

const allowed = new Set('h1 h2 h3 h4 h5 h6 p br b strong em i span div ul ol li a img video form fieldset legend label input textarea'.split(' '));
const attributes = new Set('id lang dir alt width height controls type name for placeholder value checked'.split(' '));
const localMedia = new Set(['/codra.jpg','/codra-logo.png','/example.mp4']);
export function previewTitle(html) {
  const documentSource = document.createElement('template');
  documentSource.innerHTML = html;
  const title = [...documentSource.content.querySelectorAll('title')].find(element => element.namespaceURI === 'http://www.w3.org/1999/xhtml');
  return title?.textContent.replace(/\s+/gu,' ').trim() ?? '';
}

export function previewHtml(html, title = previewTitle(html)) {
  const input = document.createElement('template');
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body\s*>/i);
  input.innerHTML = body ? body[1] : html;
  const output = document.createElement('template');
  function append(node, parent) {
    if (node.nodeType===Node.TEXT_NODE) {parent.append(document.createTextNode(node.textContent));return;}
    if (node.nodeType!==Node.ELEMENT_NODE || !allowed.has(node.localName)) return;
    const clean = document.createElement(node.localName);
    for (const {name,value} of node.attributes) {
      if (attributes.has(name) || ((name==='src'||name==='poster') && localMedia.has(value)) || (name==='href' && /^#[\w\-\p{L}]+$/u.test(value))) clean.setAttribute(name,value);
    }
    for (const child of node.childNodes) append(child,clean);
    parent.append(clean);
  }
  for (const child of input.content.childNodes) append(child,output.content);
  const safeTitle = title.replaceAll('&','&amp;').replaceAll('<','&lt;');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${safeTitle}</title><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${location.origin}; media-src ${location.origin}; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><style>body{font:16px/1.6 Arial,sans-serif;padding:12px;overflow-wrap:anywhere}img,video{max-width:100%;height:auto}input,textarea{max-width:95%;margin:4px}</style></head><body>${output.innerHTML}</body></html>`;
}
