// 主题相关的服务端安全常量（禁止放进 'use client' 模块后从服务端调用）。
export const THEME_STORAGE_KEY = 'card-admin-theme'

// 在 React 挂载前由内联脚本执行，避免浅/深色闪烁（见 [locale]/layout.tsx）。
export const THEME_INIT_SCRIPT =
  "(function(){try{var t=localStorage.getItem('card-admin-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var r=document.documentElement;r.classList.toggle('dark',t==='dark');r.style.colorScheme=t;}catch(e){}})();"
