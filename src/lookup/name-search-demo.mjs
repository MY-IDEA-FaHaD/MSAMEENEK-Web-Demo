const FIXTURES=Object.freeze([
 {displayLabel:'متجر افتراضي',phoneNumber:'+12025550123'},
 {displayLabel:'خدمة العملاء التجريبية',phoneNumber:'+12025550123'},
 {displayLabel:'مقهى تجريبي غير حقيقي',phoneNumber:'+12025550127'},
 {displayLabel:'خدمة دعم افتراضية',phoneNumber:'+12025550128'}
]);

export const NAME_SEARCH_DEMO_EXAMPLES = Object.freeze([
 { value: 'متجر افتراضي', label: 'متجر افتراضي' },
 { value: 'مقهى تجريبي', label: 'مقهى تجريبي' },
 { value: 'خدمة دعم', label: 'خدمة دعم' },
].map(example => Object.freeze(example)));

function normalize(value){return value.normalize('NFKC').replace(/\s+/gu,' ').trim().toLocaleLowerCase('ar')}
export function searchNameDemo(query){
 if(typeof query!=='string')return{status:'invalid_input',results:[]};
 const q=query.normalize('NFKC').replace(/\s+/gu,' ').trim();
 if(q.length<2||q.length>60||/[\u0000-\u001f\u007f-\u009f]/u.test(q))return{status:'invalid_input',results:[]};
 const needle=normalize(q);
 const results=FIXTURES.filter(item=>normalize(item.displayLabel).includes(needle)).map(item=>Object.freeze({...item,synthetic:true}));
 return results.length?Object.freeze({status:'results',results:Object.freeze(results)}):Object.freeze({status:'no_data',results:[]});
}
