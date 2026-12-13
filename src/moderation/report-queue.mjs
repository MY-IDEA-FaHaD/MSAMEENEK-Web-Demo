const ALLOWED_REASONS=new Set(['اسم غير لائق','ألفاظ مسيئة','انتحال أو تضليل','معلومة غير صحيحة','سبب آخر']);
const TRANSITIONS=Object.freeze({
 pending:new Set(['in_review','closed']),
 in_review:new Set(['needs_info','closed']),
 needs_info:new Set(['in_review','closed']),
 closed:new Set(),
});
const LABELS=Object.freeze({pending:'بانتظار المراجعة',in_review:'قيد المراجعة',needs_info:'يتطلب معلومات إضافية',closed:'مغلق تجريبيًا'});
export const MODERATION_STATUSES=LABELS;
export function createModerationQueue(){
 let sequence=0;
 const reports=[];
 return Object.freeze({
  createReport({displayName,reason,details=''}={}){
   if(typeof displayName!=='string'||!displayName.trim()||displayName.trim().length>70)return{status:'invalid_display_name'};
   if(!ALLOWED_REASONS.has(reason))return{status:'invalid_reason'};
   if(typeof details!=='string'||details.length>300)return{status:'invalid_details'};
   const report=Object.freeze({
    id:'demo-'+(++sequence),
    displayName:displayName.normalize('NFKC').replace(/\s+/gu,' ').trim(),
    reason,
    details:details.trim(),
    status:'pending',
    createdAt:new Date().toISOString(),
   });
   reports.unshift(report);
   return{status:'created',report};
  },
  transition(reportId,nextStatus){
   const index=reports.findIndex(item=>item.id===reportId);
   if(index<0)return{status:'not_found'};
   const current=reports[index];
   if(!TRANSITIONS[current.status]?.has(nextStatus))return{status:'invalid_transition',currentStatus:current.status};
   const updated=Object.freeze({...current,status:nextStatus,updatedAt:new Date().toISOString()});
   reports[index]=updated;
   return{status:'updated',report:updated};
  },
  list(){return Object.freeze(reports.map(item=>Object.freeze({...item})))},
  reset(){reports.splice(0,reports.length);sequence=0;return{status:'reset'}},
 });
}
export function getModerationStatusLabel(status){return LABELS[status]??'حالة غير معروفة'}
