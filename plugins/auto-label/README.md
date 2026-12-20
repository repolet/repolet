# @octoforge/plugin-auto-label

First-party rule-based label plugin for `issues.opened` and `pull_request.opened`. Configure `plugins.auto-label.rules` in `.github/octoforge.yml`. Rules contain a regular-expression `pattern` and a list of labels.


Rule `pattern` values are literal, case-insensitive title fragments, not regular expressions. This avoids executing repository-supplied regex and reduces ReDoS risk. Labels are trimmed and limited to 50 characters.
