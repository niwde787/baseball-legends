import { describe, expect, it } from 'vitest';
import rules from '../database.rules.json';
import { looksRight } from '../src/net/email';

describe('the email a player gives', () => {
  it('has to look like one', () => {
    for (const good of ['ana@example.com', 'a.b+c@mail.co.uk', 'x@y.pr']) expect(looksRight(good), good).toBe(true);
    for (const bad of ['', 'ana', 'ana@', 'ana@gmail', '@x.com', 'a na@x.com', 'ana@x.', `${'a'.repeat(120)}@x.com`]) expect(looksRight(bad), bad).toBe(false);
  });
  it('can only be read and changed by that player', () => {
    const own = 'auth != null && $uid === auth.uid';
    expect(rules.rules.emails.$uid).toMatchObject({ '.read': own, '.write': own });
    expect(rules.rules.emails).not.toHaveProperty('.read');
    expect(rules.rules).not.toHaveProperty('.read');
  });
});
