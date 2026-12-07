// Light/dark theme for every page.
// Loaded in <head> (not deferred) so the theme is set before the page paints, with no flash.
// Default: follow the browser/OS setting, falling back to dark. A click on the toggle saves the choice.
(function () {
    var KEY = 'theme';
    var root = document.documentElement;
    var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

    function saved() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }

    function preferred() {
        var s = saved();
        if (s === 'light' || s === 'dark') return s;
        return media && media.matches ? 'light' : 'dark';
    }

    function apply(theme) {
        root.setAttribute('data-theme', theme);
        var buttons = document.querySelectorAll('.theme-toggle');
        for (var i = 0; i < buttons.length; i++) {
            var label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
            buttons[i].setAttribute('aria-label', label);
            buttons[i].setAttribute('title', label);
        }
    }

    apply(preferred());

    // Follow OS changes until the visitor picks a theme themselves.
    if (media) {
        var onChange = function () { if (!saved()) apply(preferred()); };
        if (media.addEventListener) media.addEventListener('change', onChange);
        else if (media.addListener) media.addListener(onChange);
    }

    document.addEventListener('DOMContentLoaded', function () {
        apply(root.getAttribute('data-theme'));
        document.addEventListener('click', function (e) {
            var btn = e.target.closest && e.target.closest('.theme-toggle');
            if (!btn) return;
            var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem(KEY, next); } catch (err) {}
            apply(next);
        });
    });
})();
