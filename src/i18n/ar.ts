/** The Arabic dictionary. The English text is the key. tests/i18n checks that nothing is missing. */
import { AR_APP } from './ar.app';
import { AR_ENGINE } from './ar.engine';
import { AR_PAGES } from './ar.pages';
import { AR_REPORT } from './ar.report';

export const AR: Record<string, string> = { ...AR_ENGINE, ...AR_APP, ...AR_PAGES, ...AR_REPORT };
