export const KERNEL_THEME_KEY = "kernel-theme";

/** Runs before paint so the first frame matches the saved or system theme. */
export const themeBootScript = `(function(){try{var k=${JSON.stringify(KERNEL_THEME_KEY)};var t=localStorage.getItem(k);var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;var v=d?"dark":"light";document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=v;localStorage.setItem(k,v);document.cookie=k+"="+v+";path=/;max-age=31536000;samesite=lax";}catch(e){}})();`;
