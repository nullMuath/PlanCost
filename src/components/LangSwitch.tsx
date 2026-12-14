import { getLang, setLang } from '../i18n';

/** Changes the language of the whole app. It names the other language, in that language. */
export function LangSwitch({ className = 'btn btn-ghost btn-sm' }: { className?: string }) {
  const arabic = getLang() === 'ar';
  return (
    <button type="button" className={`${className} lang-switch`} lang={arabic ? 'en' : 'ar'} onClick={() => setLang(arabic ? 'en' : 'ar')}>
      {arabic ? 'English' : 'العربية'}
    </button>
  );
}
