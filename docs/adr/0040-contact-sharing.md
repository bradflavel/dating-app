# 0040. Sharing contact details in a chat

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

People who get on well want to move to WhatsApp, Instagram or a phone call. Today they type their number or handle into a message, which works but is clumsy and easy to get wrong. Other dating apps offer a button that sends a contact card.

Moving off the app is also where the risks are. Romance scams usually start by getting someone onto another app quickly, where reporting doesn't reach. Once someone has your number, blocking them here doesn't stop them. So the question isn't only how to make sharing easy, but when the app should make it easy.

## Options considered

1. **Leave it to typing.** No new code, but no chance to add any care around the moment, and links typed into messages aren't clickable.
2. **Show contact details on the profile, or to every match.** Convenient for scammers more than anyone. Rejected.
3. **A share button that sends a saved detail as a card, whenever you like.** Easy, but it makes the scammer's "add me on WhatsApp" opener one tap.
4. **The same button, but only once you've both been talking for a bit, with a short reminder of what sharing means.** A little friction at the right moment, none afterwards.

## Decision

I chose option 4.

- **Saved privately.** On a new Contact details page (from the Profile tab), you can save an Instagram, WhatsApp, Telegram or Snapchat handle and a phone number. They're never on your profile, and only you can read them.
- **Checked when saved.** Usernames must follow each app's own rules, and numbers need a country code (people you match with can be anywhere, and WhatsApp links need one). Pasting a profile link works too, and is reduced to the username.
- **Shared in a chat, as a card.** A contact button beside the message box lists your saved details. Tapping one sends a card: which app, the handle or number, and a button that opens the app (or calls). The browser only sends which app. The server reads the value from your saved details, so a card can never carry anything you didn't save, and its link is built from that checked value, never taken as a URL.
- **Not too early.** Sharing opens once each of you has sent 3 messages. Before that, the button explains why it can't yet. The exception is demo profiles, which only answer the opener: testers can share with them, and nobody real receives it.
- **A reminder, not a lecture.** The share list says "Only share when you're ready", with an ⓘ: once they have it they can reach you outside the app, where blocking and reporting here can't help, and a card can't be unsent.
- **A card is a message.** It counts as your turn, shows in the chat list as plain text ("Instagram: @name"), can be copied or reported from the hold menu, and is kept in a report's copy of the chat like any other message. Editing or removing a saved detail later doesn't change cards already sent.
- **Deleted with the account**, like messages.

## Consequences

- It's easier to move a good conversation elsewhere, and harder to do it in the first minute.
- Typing a number into a message is still possible. I'm not scanning messages for contact details: it would be easy to get around and would read people's messages for little gain. If scams become a problem, a warning on first messages that contain links or numbers is the next step.
- Three messages each is a guess at "talked for a bit". It's one constant (`SHARE_AFTER_MESSAGES`), so it's easy to change.
- Cards are links to other companies' sites. The app doesn't load anything from them, so the Content Security Policy doesn't change, but tapping a card leaves the app.
- A shared detail stays in the chat, and in reports, after the match ends. That's deliberate: if sharing led to harm, the evidence of who shared what needs to survive.
