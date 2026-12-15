# Open multiple URLs

A browser extension for Microsoft Edge that opens all links in a piece of text at once,
each in its own tab.

![The popup with pasted text containing three links](assets/en/screenshots/urls.png)

## Features

- Finds every http and https link in the text and skips duplicates.
- Leaves out punctuation around links,
  such as the period at the end of a sentence or a closing bracket.
- Opens the tabs in the background, so you stay on your current page.
- Asks for confirmation before opening more than 30 tabs.
- Follows the browser's light or dark theme.
- Available in English and German.

## Installation

1. Download or clone this repository.
2. Open `edge://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `src` folder.

## How to use it

1. Click the extension icon in the toolbar.
2. Paste or type any text containing links: a list, an email, notes or a chat message.
   The links don't have to be on separate lines.
3. Press Enter or click the button to open them.

## Privacy

The extension needs no permissions.
The text is only processed inside the popup and is never stored or sent anywhere.

## Support

Report problems and ideas in the
[issues](https://github.com/damidhagor/OpenMultipleUrlsBrowserExtension/issues).

## Development

See [AGENTS.md](AGENTS.md) for the repository layout, tools and conventions.
