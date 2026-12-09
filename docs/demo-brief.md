# Sketch brief (DrawPrompt)

## User's written notes

Cook mode matters most: big text, screen stays on.

## Mind map / tree

- Recipe app
  - Why
    - Stop losing family recipes
  - Must have
    - Add by photo
    - Search by ingredient
    - Cook mode
  - Later
    - Sharing
  - Not
    - Social feed

## Connectors / relations

- "Phone" → "API" (calls)
- "API" → "Database" (reads/writes)
- "API" → "OCR service" (calls)
- "Add by photo" → "OCR service" (depends on)

## Relation graph (Mermaid, same as above)

```mermaid
flowchart LR
  n1["Phone"] -->|"calls"| n2["API"]
  n2["API"] -->|"reads/writes"| n3["Database"]
  n2["API"] -->|"calls"| n4["OCR service"]
  n5["Add by photo"] -->|"depends on"| n4["OCR service"]
```

## Boxes / circles (position relative to the whole sketch)

- Box "Phone", at bottom-left
- Box "API", at bottom
- Box "Database", at bottom-right
- Box "OCR service", at bottom-right

---
Treat this file as the source for text; see sketch.png in the same folder for layout, freehand and annotations.