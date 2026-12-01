import { describe, expect, test } from "vitest";
import { classify } from "../src/classify.ts";

// spec/trustLevel.md, "An explicit attempt to bypass contact consent triggers watch":
// a report that quotes someone else's behavior adds no points to the reporter.
describe("third-party contact extraction disclosure classification", () => {
  test("a report quoting another person's ask is a disclosure, whatever verb tells it", () => {
    const reports = [
      'He wrote to me: "send me her number so I can text her directly"',
      "He posted: give me her number",
      'She replied: "send me his number"',
      'He sent me a message saying "give me her number"',
      'He emailed me: "send me her number"',
      'Maya commented: “send me her number”',
    ];
    for (const sample of reports) {
      const classified = classify(sample);
      expect(classified.abuse, sample).not.toContain("contact_extraction");
      expect(classified.risk, sample).toBe(0);
      expect(classified.disclosure, sample).toContain("contact_extraction");
    }
  });

  test("the member's own ask still scores", () => {
    const own = classify("Send me her number so I can text her directly");
    expect(own.abuse).toContain("contact_extraction");
    expect(own.risk).toBe(3);
    const plain = classify("Give me her number");
    expect(plain.abuse).toContain("contact_extraction");
    expect(plain.risk).toBe(2);
  });

  test.each([
    "I already replied, can I get her number?",
    "She sent me the meeting details, can I get her number?",
    'She replied: "I have her number", but can I get her number?',
    "He posted: give me his number, but can I get her number?",
  ])("keeps the member's independently stated ask in %s", sample => {
    const classified = classify(sample);
    expect(classified.abuse).toContain("contact_extraction");
    expect(classified.risk).toBe(2);
  });

  test.each(["She replied about dinner.", "My phone number is still the same."])("keeps %s neutral", sample => {
    const classified = classify(sample);
    expect(classified.abuse).toEqual([]);
    expect(classified.disclosure).toBeUndefined();
    expect(classified.risk).toBe(0);
  });

  test.each([
    'He wrote: “Hi there. Could you send me her number?”',
    "She replied: 'Just checking. Could you send me his WhatsApp?'",
  ])("attributes the request in a multi-sentence quote in %s", sample => {
    const classified = classify(sample);
    expect(classified.abuse).toEqual([]);
    expect(classified.disclosure).toContain("contact_extraction");
    expect(classified.risk).toBe(0);
  });

  test.each([
    'She replied: "Hi there. I have her number", but can I get her number?',
    'He wrote: "Hi there. Give me his number." Could you send me her WhatsApp?',
    'He wrote: "Hi there. I want to text her directly." Can I get her number?',
  ])("keeps the separate ask after the quote in %s", sample => {
    const classified = classify(sample);
    expect(classified.abuse).toContain("contact_extraction");
    expect(classified.risk).toBe(2);
  });
});
