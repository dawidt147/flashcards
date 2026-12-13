export const KERNEL_THEME_KEY = "kernel-theme";

/** Runs before paint so the first frame matches the saved or system theme. */
export const themeBootScript = `(function(){try{var k=${JSON.stringify(KERNEL_THEME_KEY)};var t=localStorage.getItem(k);var pref=t==="light"||t==="dark"||t==="system"?t:null;var dark=pref==="dark"||((pref===null||pref==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",dark);document.documentElement.style.colorScheme=dark?"dark":"light";var stored=pref===null?(dark?"dark":"light"):pref;if(pref===null){localStorage.setItem(k,stored);}document.cookie=k+"="+stored+";path=/;max-age=31536000;samesite=lax";}catch(e){}})();`;
