const REQUESTS=Object.freeze({
access:{label:'طلب الاطلاع أو الحصول على نسخة',purpose:'فهم البيانات التي تعالجها مسمّينك والحصول على نسخة عند انطباق الحق.',steps:['تحديد نطاق البيانات','التحقق من الهوية عبر قناة آمنة في الخدمة الفعلية','مراجعة البيانات والقيود النظامية','الرد عبر قناة موثوقة']},
correction:{label:'طلب تصحيح بيانات',purpose:'مراجعة معلومة غير دقيقة أو استكمال بيانات ناقصة.',steps:['تحديد المعلومة محل التصحيح','التحقق من مصدرها ودليل التصحيح','تحديث البيانات أو بيان سبب عدم التعديل','إشعار الأطراف المتأثرة عند وجوب ذلك']},
deletion:{label:'طلب حذف بيانات',purpose:'طلب حذف البيانات عندما ينطبق الحق ولا يوجد مسوغ نظامي للاحتفاظ بها.',steps:['تحديد البيانات المطلوبة','تقييم التزامات الاحتفاظ','الحذف أو التقييد عند الاقتضاء','تأكيد النتيجة وحدود النسخ الاحتياطية']},
objection:{label:'اعتراض على المعالجة',purpose:'مراجعة الاعتراض على معالجة بيانات شخصية وفق الأساس النظامي المنطبق.',steps:['تحديد المعالجة محل الاعتراض','مراجعة الأساس والغرض','تقييم الاعتراض والحقوق ذات الصلة','إبلاغ صاحب الطلب بالنتيجة']},
withdraw:{label:'سحب مساهمة سابقة',purpose:'طلب إيقاف استخدام مساهمة سابقة متى كان السحب متاحًا.',steps:['تحديد المساهمة عبر قناة آمنة','إيقاف الاستخدام المستقبلي عند انطباق السحب','مراجعة النسخ والنتائج المنشورة','تأكيد ما تم وما يتعذر تغييره']},
inquiry:{label:'استفسار عن مصدر البيانات',purpose:'معرفة مصدر فئة بيانات والغرض من استخدامها والجهات التي قد تتلقاها.',steps:['تحديد فئة البيانات','مراجعة سجل المصدر والغرض','شرح حدود الاستخدام والاحتفاظ','توجيه الاستفسار لمسؤول الخصوصية']}
});
const SCOPES=Object.freeze({account:'بيانات الحساب',caller_labels:'مساهمات أسماء العرض',insight:'بيانات مسمّينك Insight',activity:'أحداث النشاط داخل مسمّينك',all:'كل الفئات التي تنطبق'});
export const PRIVACY_REQUEST_TYPES=Object.freeze(Object.entries(REQUESTS).map(([value,x])=>({value,label:x.label})));
export const PRIVACY_REQUEST_SCOPES=Object.freeze(Object.entries(SCOPES).map(([value,label])=>({value,label})));
export function buildPrivacyRequestPreview({requestType,scope,acknowledgement=false}={}){
 const r=REQUESTS[requestType]; if(!r||!Object.hasOwn(SCOPES,scope)) return {status:'invalid_selection'};
 if(acknowledgement!==true) return {status:'acknowledgement_required'};
 return Object.freeze({status:'preview_only',previewOnly:true,submitted:false,stored:false,transmitted:false,requestLabel:r.label,scopeLabel:SCOPES[scope],purpose:r.purpose,steps:Object.freeze([...r.steps]),disclosure:'نموذج توضيحي فقط. لم يُنشأ طلب ولم يُمنح رقم متابعة ولم يتم التواصل مع مسمّينك.',safetyNote:'لا تدخل رقم هوية أو هاتف أو بريدًا أو مستندات شخصية في هذه المعاينة. التحقق الفعلي يجب أن يتم عبر قناة آمنة.'});
}
