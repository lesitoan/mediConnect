import { isWithinReceptionCheckInHours } from './check-in-hours';

describe('isWithinReceptionCheckInHours', () => {
  it.each([
    ['06:59:59+07:00', false],
    ['07:00:00+07:00', true],
    ['17:59:59+07:00', true],
    ['18:00:00+07:00', false],
  ])('check-in is allowed at %s: %s', (time, expected) => {
    expect(isWithinReceptionCheckInHours(new Date(`2026-12-06T${time}`))).toBe(
      expected,
    );
  });

  it('uses Vietnam clinic time regardless of the runtime timezone', () => {
    expect(
      isWithinReceptionCheckInHours(new Date('2026-12-06T00:00:00.000Z')),
    ).toBe(true);
  });
});
