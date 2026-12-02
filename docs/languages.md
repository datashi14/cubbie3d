# Interface languages

Open **Field guide → Interface language** to choose English, German, Spanish, Polish, Portuguese, or Russian. Navigation, planner controls and metrics, cabinet construction settings, shop-document controls, library, stock and costing controls, the private library, and AI editing controls use the selected language. The choice persists on this browser and updates controls that open later.

## Three language settings

- **Interface language** changes the editor’s controls, headings, tooltips, selected status labels and field-guide summaries.
- **Document headings** in the designer’s shop documents selects the language of the supported print headings.
- **Proposal language** selects the language of the customer-facing offer.

Part names, materials, project titles, notes, entered values, and stock records retain their original spelling. Built-in AI quick commands and command names use English. Provider responses, detailed build warnings, some dialog explanations, errors, preset names and workshop operation descriptions may use English. New quotes use US dollars (USD) in every language. The document language determines digit grouping, decimal separators, and the placement of the currency symbol.

## Maintaining translations

The translation table in `public/locales/messages.js` uses one row per English UI message. The columns are English, German, Spanish, Polish, Portuguese and Russian in that order. Unit and numeric templates in `public/i18n.js` retain numbers, dimensions and identifiers. Mark user-provided UI text with `translate="no"`. Option translation is restricted to named selectors with explicit option values so switching languages preserves form submissions.

```sh
node tests/i18n.mjs
```

The test checks every language column, missing or duplicate keys, formatting and fallback behavior. The browser suite covers language selection and navigation across views.
