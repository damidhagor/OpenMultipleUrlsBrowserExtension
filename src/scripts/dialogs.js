/**
 * Gives every dialog a title bar: its `<h2>` followed by the close button of the
 * `titleBar` template. Must run before the page is localized, which labels the buttons.
 */
export function addTitleBars() {
    const template = document.getElementById("titleBar");
    for (const title of document.querySelectorAll("dialog > h2")) {
        const titleBar = template.content.firstElementChild.cloneNode(true);
        title.replaceWith(titleBar);
        titleBar.prepend(title);
    }
}
