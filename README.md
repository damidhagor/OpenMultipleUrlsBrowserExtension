# Open multiple URLs

[![CI](https://github.com/damidhagor/OpenMultipleUrlsBrowserExtension/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/damidhagor/OpenMultipleUrlsBrowserExtension/actions/workflows/ci.yml)
<a href="https://microsoftedge.microsoft.com/addons/detail/open-multiple-urls/lapombojolgaadlcklbjochpkbjinidd"><img src="assets/edge-add-ons-badge.png" alt="Get it from Microsoft Edge" height="32"></a>

A browser extension for Microsoft Edge that opens all links in a piece of text at once,
each in its own tab.

![The popup with pasted text containing three links](assets/en/screenshots/urls.png)

## Features

- Finds every http, https and www link in the text and skips duplicates.
- Leaves out punctuation around links,
  such as the period at the end of a sentence or a closing bracket.
- Opens the tabs in the background and stays on the current page.
- Has a separate button that opens the links in a private window.
  Tab groups work there only if the extension is allowed in private windows.
- Asks for confirmation before opening more than 30 tabs; this limit can be changed or turned off.
- Settings for how links are opened:
  - Convert http links to https.
  - Only open https links.
  - Open the tabs in a new window.
  - Open the tabs as a tab group.
- Follows the browser's light or dark theme.
- Available in English, German, Spanish, French, Brazilian Portuguese, Polish, Russian,
  Ukrainian, Japanese, Simplified Chinese and Traditional Chinese.

## Installation

Install it from
[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/open-multiple-urls/lapombojolgaadlcklbjochpkbjinidd).

To run it from source instead:

1. Download or clone this repository.
2. Open `edge://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `src` folder.

## How to use it

1. Click the extension icon in the toolbar.
2. Paste or type any text containing links: a list, an email, notes or a chat message.
   The links don't have to be on separate lines.
3. Press Enter or click the button to open them.

## Privacy

The extension only needs permission to save its settings.
They are saved in the browser and synced if browser sync is turned on.
The text is only processed inside the popup and is never stored or sent anywhere.

## Support

Report problems and ideas in the
[issues](https://github.com/damidhagor/OpenMultipleUrlsBrowserExtension/issues).

## Development

See [AGENTS.md](AGENTS.md) for the repository layout, tools and conventions.
