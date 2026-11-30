# ER diagram

![ER diagram, Chen notation](er_diagram_chen.png)

(`er_diagram_chen.svg` is the same diagram as a scalable vector file for printing.)

Crow's-foot version (renders on GitHub):

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : "has"
    USERS ||--o{ REPORTS : "files"
    USERS ||--o{ CLAIMS : "submits"
    USERS |o--o{ CLAIMS : "reviews (admin)"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS |o--o{ SEARCH_LOG : "searches"
    USERS |o--o{ LOGIN_AUDIT : "attempts"
    CATEGORIES |o--o{ CATEGORIES : "parent of"
    CATEGORIES ||--o{ ITEMS : "classifies"
    ITEMS ||--|| REPORTS : "described in"
    ITEMS ||--o{ ITEM_TAGS : "tagged"
    TAGS ||--o{ ITEM_TAGS : "used in"
    LOCATIONS ||--o{ REPORTS : "occurred at"
    LOCATIONS |o--o{ REPORTS : "held at"
    REPORTS ||--o{ MATCHES : "LOST side"
    REPORTS ||--o{ MATCHES : "FOUND side"
    REPORTS ||--o{ CLAIMS : "is for"
    MATCHES |o--o{ CLAIMS : "supports"
    REPORTS ||--o{ STATUS_HISTORY : "audited by"
```

The mapping of every relationship to tables and keys is in [PROJECT_REPORT.md](PROJECT_REPORT.md), sections 5 and 6.
