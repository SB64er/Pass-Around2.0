import { describe, expect, it } from 'vitest';
import { html, raw } from './html';

describe('html', () => {
  it('escaped Benutzerinhalte', () => {
    const name = '<img src=x onerror=alert(1)>"\'&';
    expect(html`<b title="${name}">${name}</b>`.s).toBe(
      '<b title="&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;">&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;</b>',
    );
  });
  it('verschachtelt ohne doppeltes Escaping', () => {
    expect(html`<p>${html`<i>${'a<b'}</i>`}${[raw('<br>'), 'x']}</p>`.s).toBe('<p><i>a&lt;b</i><br>x</p>');
  });
  it('null/undefined/boolean erzeugen nichts', () => {
    expect(html`${null}${undefined}${false}${true}${0}`.s).toBe('0');
  });
});
