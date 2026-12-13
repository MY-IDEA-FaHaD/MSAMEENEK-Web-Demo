import{buildPrivacyRequestPreview,PRIVACY_REQUEST_TYPES,PRIVACY_REQUEST_SCOPES}from'./privacy-request-preview.mjs';
const type=document.querySelector('#privacyRequestType'),scope=document.querySelector('#privacyRequestScope'),ack=document.querySelector('#privacyRequestAcknowledged'),button=document.querySelector('#previewPrivacyRequest'),out=document.querySelector('#privacyRequestPreviewResult');
function add(parent,tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;parent.append(n);return n}
function fill(sel,items){for(const x of items){const o=document.createElement('option');o.value=x.value;o.textContent=x.label;sel.append(o)}}
function render(r){out.replaceChildren();out.hidden=false;if(r.status==='invalid_selection'){add(out,'p','اختر نوع الطلب ونطاقه.','privacy-preview-warning');return}if(r.status==='acknowledgement_required'){add(out,'p','أكّد فهمك أن المعاينة لا ترسل طلبًا حقيقيًا.','privacy-preview-warning');return}
 add(out,'h3','ملخص طلب الخصوصية التوضيحي');add(out,'p',r.requestLabel,'privacy-preview-title');add(out,'p','النطاق: '+r.scopeLabel);add(out,'p',r.purpose);add(out,'b','الخطوات المتوقعة في الخدمة الفعلية');const list=document.createElement('ol');r.steps.forEach(s=>add(list,'li',s));out.append(list);add(out,'p',r.disclosure,'privacy-preview-warning');add(out,'p',r.safetyNote,'privacy-preview-safety');add(out,'p','الحالة: لم يُرسل · لم يُخزّن · لا يوجد رقم طلب.','privacy-preview-status')}
if(type&&scope&&ack&&button&&out){fill(type,PRIVACY_REQUEST_TYPES);fill(scope,PRIVACY_REQUEST_SCOPES);button.addEventListener('click',()=>render(buildPrivacyRequestPreview({requestType:type.value,scope:scope.value,acknowledgement:ack.checked})))}

window.WshPrivacyRequestDemo = Object.freeze({
 reset(){if(type)type.selectedIndex=0;if(scope)scope.selectedIndex=0;if(ack)ack.checked=false;if(out){out.replaceChildren();out.hidden=true;}}
});
