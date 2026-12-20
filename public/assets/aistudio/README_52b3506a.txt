حزمة نماذج الدفاتر في «آن / مسطور»
(كل شيء مبرمج بالكود في three.js — لا توجد ملفات نماذج جاهزة GLB أو FBX)

code/scene/softLeatherJournal.ts   الدفتر الجلدي المخيّط: هندسة الكتلة المنحنية، الجلد والغلاف والمطاط والسير، الورق المخيّط،
                                   وبرمجية التحريك (فتح وإغلاق الدفتر وقلب الصفحات ولفّ الغلاف)
code/scene/paperSheet.ts           الورقة: خلفيات صور الورق الحقيقية وتقادم الورق وطبقة الخطوط المتجهة فوقها
code/scene/sahifaTextures.ts       الخامات: الجلد والخشب والفلين والورق القطني (ألوان، نورمال، خشونة)،
                                   ورسم صفحات الدفتر المجلّد والتقويم وأغلفة الكتب (بخط ديجي شولاك)
code/scene/pureTexelPipeline.ts    تهيئة الخامات (مسار التكسل) وتخزينها
code/scene/sahifaBaker.ts          خَبز الإضاءة والجو
code/scene/sahifaSceneBuilder.ts   تركيب المشهد: الدفتر الجلدي الرئيسي (binder) وفتحه وطيّه ومحطّاته، وتوليد الدفاتر
code/scene/ephemeraEngine.ts       العناصر الملصقة على الصفحات (ملاحظات، صور، ستيكرات)
code/scene/smartShadow.ts          الظل الذكي حسب الخامة
code/scene/loadProgress.ts         تتبّع التحميل (يحتاجه paperSheet)
code/types/sahifa.ts               أنواع البيانات (الدفتر، الصفحة، العناصر)
code/utils/bookExporter.ts         تصدير الكتب
assets/paper, assets/aistudio      صور الورق والخامات التي تستدعيها الأكواد (المسارات ./mastoor/...)
assets/fonts/digi-cholak.ttf       خط الورق

ملاحظة: الأكواد تعتمد على three وعلى مكتبات المشروع (idb-keyval وغيرها)، ومنسوخة كما هي من المستودع LamaAlk/Aan_lama.
