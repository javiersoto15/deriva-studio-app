// A <picture> does not move on to its other files when the chosen one fails to
// load. Mark a <source> with this attribute and render the script ahead of the
// picture: on an error the marked file is dropped, once, and the browser picks
// again. Inline and ES5 so it also works before, or without, the client bundle.
export const TRY_FIRST = { "data-try-first": "" } as const;

export const PICTURE_FALLBACK = `document.addEventListener("error",function(e){
var p=e.target&&e.target.parentNode;
var s=p&&p.nodeName==="PICTURE"&&p.querySelector("source[data-try-first]");
if(s){s.removeAttribute("data-try-first");s.media="not all"}
},true)`;
