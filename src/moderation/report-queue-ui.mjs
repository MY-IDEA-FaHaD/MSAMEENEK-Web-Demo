import{createModerationQueue,getModerationStatusLabel}from'./report-queue.mjs';
const form=document.querySelector('#reportForm');
const feedback=document.querySelector('#reportFeedback');
const root=document.querySelector('#moderationQueue');
const queue=createModerationQueue();
const labels={in_review:'بدء المراجعة',needs_info:'طلب معلومات إضافية',closed:'إغلاق تجريبي'};
function add(parent,tag,text,cls){const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;parent.append(node);return node}
function transition(id,status){const result=queue.transition(id,status);if(result.status==='updated')render();else if(root){root.setAttribute('data-error',result.status)}}
function render(){
 if(!root)return;
 root.replaceChildren();
 const reports=queue.list();
 const heading=document.createElement('div');heading.className='moderation-queue-heading';
 add(heading,'b','قائمة البلاغات التجريبية');
 add(heading,'span',String(reports.length)+' بلاغ','muted small');
 root.append(heading);
 if(reports.length===0){add(root,'p','لا توجد بلاغات تجريبية بعد. جهّز بلاغًا أعلاه ليظهر هنا.','muted small');return}
 for(const report of reports){
  const card=document.createElement('article');card.className='moderation-ticket';
  const top=document.createElement('div');top.className='moderation-ticket-top';
  add(top,'b',report.displayName);
  add(top,'span',getModerationStatusLabel(report.status),'moderation-ticket-status status-'+report.status);
  card.append(top);
  add(card,'p','سبب البلاغ: '+report.reason);
  if(report.details)add(card,'p','التفاصيل: '+report.details);
  add(card,'small','مرجع تجريبي محلي: '+report.id);
  const actions=document.createElement('div');actions.className='moderation-ticket-actions';
  const allowed=report.status==='pending'?['in_review','closed']:report.status==='in_review'?['needs_info','closed']:report.status==='needs_info'?['in_review','closed']:[];
  for(const status of allowed){
   const button=document.createElement('button');button.type='button';button.className='btn secondary';button.textContent=labels[status];button.addEventListener('click',()=>transition(report.id,status));actions.append(button);
  }
  if(allowed.length===0)add(actions,'span','لا توجد إجراءات أخرى في هذه المحاكاة.','muted tiny');
  card.append(actions);root.append(card);
 }
}
if(form&&feedback&&root){
 form.addEventListener('submit',event=>{
  event.preventDefault();
  const result=queue.createReport({
   displayName:document.querySelector('#reportedName')?.value,
   reason:document.querySelector('#reportReason')?.value,
   details:document.querySelector('#reportDetails')?.value??'',
  });
  feedback.hidden=false;
  if(result.status!=='created'){
   feedback.textContent=result.status==='invalid_display_name'?'اكتب اسم عرض تجريبيًا صحيحًا.':result.status==='invalid_reason'?'اختر سببًا من القائمة.':'اختصر التفاصيل إلى 300 حرف.';
   return;
  }
  feedback.textContent='أُضيف البلاغ إلى قائمة محلية مؤقتة. لم يُرسل إلى خادم أو مراجع حقيقي.';
  form.reset();render();
 });
 render();
}
window.WshModerationDemo=Object.freeze({
 reset(){queue.reset();form?.reset();if(feedback){feedback.hidden=true;feedback.textContent=''}if(root)root.removeAttribute('data-error');render()},
});
