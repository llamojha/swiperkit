// Pure helpers, kept apart from the page so they can be tested without a browser.

export const BASE = '/api/apps/swiperkit-studio'
export const DESCRIPTION_MAX = 200

/** One line, 1 to 200 characters (R3.2). */
export function descriptionOk(text: string): boolean {
  return text.length >= 1 && text.length <= DESCRIPTION_MAX && !/[\r\n]/.test(text)
}

export type Stage = 'setup' | 'choose' | 'drafting' | 'review' | 'running' | 'result'

export function stateWords(state: string | null | undefined, failed: boolean): string {
  if (failed || !state) return 'Failed: no valid log'
  if (state === 'generated') return 'Generated. The app is ready to preview.'
  if (state === 'needs-input') return 'Needs input. The run stopped and names what is missing.'
  if (state === 'core-gap') return 'Core gap. The generator needs a capability SwiperKit does not have yet.'
  return 'Failed: no valid log'
}
