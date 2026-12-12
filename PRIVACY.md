# Privacy Policy for VoiceFast

**Last updated: December 12, 2026**

This policy covers the Microsoft Edge version of VoiceFast. VoiceFast is a browser extension that turns your speech into text in a web page text field. It explains what the extension does with information on your device. VoiceFast is published by the maintainer of the GitHub repository [y1991222/VoiceFast](https://github.com/y1991222/VoiceFast).

## Summary

VoiceFast does not require an account. It does not run its own server, and it does not sell information. Listening time, character counts, and recent transcripts are stored only in your browser. In Microsoft Edge, the audio of your speech is handled by Microsoft’s speech-recognition service, not by VoiceFast.

## Information the extension handles

### Speech and transcripts

When you start listening, the extension uses Microsoft Edge’s built-in speech recognition. Edge sends the audio to Microsoft’s speech-recognition service so it can return text. VoiceFast does not receive the raw audio, and it does not send the audio to the VoiceFast developer or to any other company.

The extension does receive the text the browser returns. It types that text into the field you are using. It also saves, on your device only:

- how many characters were recognized
- how long listening stayed on
- up to 40 of the most recent transcript snippets for the current day

These records are kept in the browser’s extension storage (`chrome.storage.local`) so the panel can show today’s totals and the all-time total. They are not uploaded to VoiceFast.

### Floating button preference

If you hide the floating button, the extension stores that choice in the page’s `sessionStorage` for the current site and tab. That value stays in the browser. It is cleared when that browsing session ends, and it is not sent to VoiceFast.

### Feedback you choose to send

The Feedback control opens a GitHub issue page for this project: [github.com/y1991222/VoiceFast/issues/new](https://github.com/y1991222/VoiceFast/issues/new). Nothing is sent until you submit the issue yourself. What you type there is handled by GitHub under [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-privacy-statement), not by VoiceFast.

## What VoiceFast does not do

- It does not ask you to create an account.
- It does not collect your name, email address, or payment information.
- It does not read your browsing history, and it does not send the address of the page you are on to the developer.
- It does not include advertising or analytics trackers.
- It does not sell or rent information.

The extension does insert recognized text into the page you are using, because that is the feature. The page you are typing on can then see that text, the same way it would see text you typed yourself.

## Permissions

VoiceFast requests only the access it needs for dictation:

- **Storage**, to keep the local usage totals and recent transcripts described above.
- **Active tab and scripting**, to show the panel and floating button on the page you are using and to place recognized text into the focused field.
- **Access to websites you visit**, because dictation has to work in ordinary text fields on those sites. The extension does not send those page addresses to the developer.

## How long information stays

Local usage records stay in extension storage until you remove the extension or clear the extension’s data in the browser. The hidden-button flag lasts only for the current site session. Speech audio is processed by Microsoft under Microsoft’s own retention rules. VoiceFast does not keep a copy of the audio.

## Children

VoiceFast is not directed at children under 13, and it does not knowingly collect personal information from children.

## Changes

If this policy changes, the updated version will replace this file and the “Last updated” date will change. Continued use of the extension after an update means you accept the revised policy.

## Contact

Questions about this policy can be sent by opening an issue:

[https://github.com/y1991222/VoiceFast/issues/new](https://github.com/y1991222/VoiceFast/issues/new)
