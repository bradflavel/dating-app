import { describe, expect, it } from "vitest";
import { CONTACTS, contactText, parsePhone } from "./options";

describe("contact details", () => {
  it("takes a username however it was typed or pasted", () => {
    const ig = CONTACTS.instagram.parse;
    expect(ig("@sam.jones")).toBe("sam.jones");
    expect(ig(" sam_jones ")).toBe("sam_jones");
    expect(ig("https://www.instagram.com/sam.jones/?hl=en")).toBe("sam.jones");
    expect(CONTACTS.telegram.parse("https://t.me/sam_jones")).toBe("sam_jones");
    expect(CONTACTS.snapchat.parse("snapchat.com/add/sam-j")).toBe("sam-j");
  });

  it("refuses anything that isn't a valid username for that app", () => {
    expect(CONTACTS.instagram.parse("sam..jones")).toBeNull();
    expect(CONTACTS.instagram.parse("sam jones")).toBeNull();
    expect(CONTACTS.instagram.parse("javascript:alert(1)")).toBeNull();
    expect(CONTACTS.instagram.parse("a".repeat(31))).toBeNull();
    expect(CONTACTS.telegram.parse("sam")).toBeNull(); // at least 5
    expect(CONTACTS.telegram.parse("1samjones")).toBeNull();
    expect(CONTACTS.snapchat.parse("<b>sam</b>")).toBeNull();
    expect(CONTACTS.instagram.parse("")).toBeNull();
  });

  it("needs international numbers, and keeps them readable", () => {
    expect(parsePhone("+61 400 123 456")).toBe("+61 400 123 456");
    expect(parsePhone("0061 (400) 123-456")).toBe("+61 400 123 456");
    expect(parsePhone("+639171234567")).toBe("+639171234567");
    expect(parsePhone("+ 63  917.123.4567")).toBe("+63 917 123 4567");
    expect(parsePhone("0400 123 456")).toBeNull(); // no country code
    expect(parsePhone("+61 400")).toBeNull(); // too short
    expect(parsePhone("+1234567890123456")).toBeNull(); // too long
    expect(parsePhone("+61 400 abc 456")).toBeNull();
  });

  it("builds each app's link from the checked value", () => {
    expect(CONTACTS.instagram.link("sam.jones")).toBe("https://instagram.com/sam.jones");
    expect(CONTACTS.whatsapp.link("+61 400 123 456")).toBe("https://wa.me/61400123456");
    expect(CONTACTS.telegram.link("sam_jones")).toBe("https://t.me/sam_jones");
    expect(CONTACTS.snapchat.link("sam-j")).toBe("https://snapchat.com/add/sam-j");
    expect(CONTACTS.phone.link("+61 400 123 456")).toBe("tel:+61400123456");
  });

  it("reads as plain text in previews and reports", () => {
    expect(contactText("instagram", "sam.jones")).toBe("Instagram: @sam.jones");
    expect(contactText("phone", "+61 400 123 456")).toBe("Phone: +61 400 123 456");
  });
});
