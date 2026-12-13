import{buildModerationReviewPreview,MODERATION_PREVIEW_CASES}from'./moderation-review-preview.mjs';
const select=document.querySelector('#moderationPreviewCase'),button=document.querySelector('#showModerationPreview'),out=document.querySelector('#moderationPreviewResult');
function add(parent,tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;parent.append(n)}
if(select&&button&&out){for(const x of MODERATION_PREVIEW_CASES){const o=document.createElement('option');o.value=x.value;o.textContent=x.label;select.append(o)}
button.addEventListener('click',()=>{const r=buildModerationReviewPreview({caseType:select.value});out.replaceChildren();out.hidden=false;if(r.status!=='preview_only'){add(out,'p','اختر حالة من القائمة.');return}add(out,'h3',r.label);add(out,'p','موضع المراجعة: '+r.concern);add(out,'p','حدود الأدلة: '+r.evidence);add(out,'b','مسار المراجعة المقترح');const list=document.createElement('ol');r.steps.forEach(s=>add(list,'li',s));out.append(list);add(out,'p',r.outcome,'moderation-preview-warning');add(out,'p',r.disclosure,'moderation-preview-status')})}

window.WshModerationReviewDemo = Object.freeze({
  reset() {
    if (select) select.selectedIndex = 0;
    if (out) {
      out.replaceChildren();
      out.hidden = true;
    }
  },
});
