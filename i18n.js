import {appStorage} from './user-storage.js';
import {english} from './tuner-en.js';

const supported=['ja','en'];
let language='ja';
try{const saved=appStorage?.getItem('vtm-ui-language');if(supported.includes(saved))language=saved;}catch{}
export const getLanguage=()=>language;
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const patterns=Object.entries(english).filter(([key])=>/\{\d+\}/.test(key)).sort(([a],[b])=>b.replace(/\{\d+\}/g,'').length-a.replace(/\{\d+\}/g,'').length).map(([key,value])=>{
  const indexes=[];let last=0,source='';
  for(const m of key.matchAll(/\{(\d+)\}/g)){source+=escapeRegex(key.slice(last,m.index))+'([\\s\\S]*?)';indexes.push(Number(m[1]));last=m.index+m[0].length;}
  return {regex:new RegExp('^'+source+escapeRegex(key.slice(last))+'$'),indexes,value};
});

// Translate application-owned copy at the presentation boundary. Data IDs,
// note naming, device names, and user-entered titles remain separate.
export function translate(value,locale=language,depth=0){
  const raw=String(value??'');if(locale!=='en'||depth>4)return raw;
  const [,before,text,after]=raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if(Object.hasOwn(english,text)&&!text.includes('{'))return before+english[text]+after;
  for(const {regex,indexes,value:template} of patterns){
    const match=regex.exec(text);if(!match)continue;
    const args={};indexes.forEach((index,i)=>{args[index]=translate(match[i+1],'en',depth+1);});
    return before+template.replace(/\{(\d+)\}/g,(_,index)=>args[index]??'')+after;
  }
  return raw;
}

const textSources=new WeakMap(),attributeSources=new WeakMap();
function renderText(node,source){textSources.set(node,String(source??''));const next=translate(source);if(node.nodeValue!==next)node.nodeValue=next;}
export function setLocalizedText(element,source){
  const raw=String(source??''),next=translate(raw);
  if(element.textContent!==next)element.textContent=next;
  if(element.firstChild?.nodeType===3)textSources.set(element.firstChild,raw);
  return next;
}
export function setLocalizedAttribute(element,name,source){
  let attrs=attributeSources.get(element);if(!attrs){attrs=new Map();attributeSources.set(element,attrs);}
  attrs.set(name,String(source));element.setAttribute(name,translate(source));
}
export function localizedOption(text,value,defaultSelected=false,selected=false){
  const option=new Option('',value,defaultSelected,selected);setLocalizedText(option,text);return option;
}
const attributes=['aria-label','aria-valuetext','title','placeholder'];
export function localizeTree(root){
  function visit(node){
    if(node.nodeType===3){renderText(node,textSources.get(node)??node.nodeValue);return;}
    if(node.nodeType!==1&&node.nodeType!==9&&node.nodeType!==11)return;
    if(node.nodeType===1){
      if(node.matches('script,style,[data-i18n-skip]'))return;
      const names=[...attributes];if(node.tagName==='OPTGROUP')names.push('label');if(node.matches('meta[name="description"]'))names.push('content');
      for(const name of names)if(node.hasAttribute(name))setLocalizedAttribute(node,name,attributeSources.get(node)?.get(name)??node.getAttribute(name));
    }
    for(const child of node.childNodes)visit(child);
  }
  visit(root);
}
export function setLanguage(value){
  if(!supported.includes(value))return;
  language=value;try{appStorage?.setItem('vtm-ui-language',value);}catch{}
  if(typeof document==='undefined')return;
  document.documentElement.lang=value;
  localizeTree(document.documentElement);
  const select=document.querySelector('#ui-language');if(select)select.value=value;
  document.dispatchEvent(new Event('vtm-language-change'));
}
export function initLanguage(){
  const select=document.querySelector('#ui-language');select.value=language;
  select.addEventListener('change',()=>setLanguage(select.value));
  document.documentElement.lang=language;localizeTree(document.documentElement);
}
