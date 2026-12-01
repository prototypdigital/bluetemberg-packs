---
description: "JSX must survive the browser translating the page: text that is conditional or changes after load is the only child of its own element, as one string."
scope: "**/*.{tsx,jsx}"
---

# Translation-safe JSX

**Why:** Chrome's built-in Translate (and similar extensions) replaces every text node on the page with its own `<font><font>…</font></font>` copy. React still holds the original node, which is now detached. When React next touches that text:

- **removes it** (conditional text beside a sibling): `removeChild` throws `NotFoundError` and the nearest error boundary replaces the page;
- **inserts an element before it** (a conditional icon before bare text): `insertBefore` throws the same;
- **updates it** (a price, a label, a distance): React edits the detached node and the screen keeps the old value. No error, just a wrong number.

React does not fix this ([facebook/react#11538](https://github.com/facebook/react/issues/11538)). Patching `Node.prototype.removeChild`/`insertBefore` stops the throws but is only a safety net: removed text lingers, inserted elements land in the wrong place, and stale values stay stale. This matters most on public, multi-market sites, where visitors translate pages.

## Rules

1. **Text that is conditional or changes after load is the only child of its own element, written as one string.** React then sets the element's text content, which replaces the translated copy.
2. **A conditional element never sits directly before bare text**, even text that never changes. Give that text its own element so the insert has an element to anchor on.
3. **A component that returns a bare string is a text node too**, even as an only child. Where its value changes after load, format the value into the host element's string instead.
4. **Select values and item labels go in their own element.** With Radix/shadcn `Select`, wrap the children of `SelectPrimitive.Value` and `ItemText` in an element, and pass a changing value as one string: a fragment of pieces stays several text nodes, and wrapping it does not fix that.
5. **When a conditional swaps one element for another with different text, give each branch its own `key`**, so React replaces the element instead of emptying it node by node.
6. **Static text may stay bare.** Copy fixed for the life of the mounted component cannot go stale. Rule 2 still applies to it. Do not wrap it for its own sake.
7. **Prove a fix with any guard off:** render, replace the text nodes the way Translate does, change the value, and assert no throw and the new value on screen.

## Examples

```tsx
// BAD — two text nodes beside a conditional sibling: stale after an update,
// and inserting the icon throws once the page is translated
<>
  {selected ? <Icon /> : null}
  {distance} {suffix}
</>

// GOOD
<>
  {selected ? <Icon /> : null}
  <span>{`${distance} ${suffix}`}</span>
</>
```

```tsx
// BAD — conditional text beside a sibling; removing it throws
<p>
  <b>{label}</b>
  {failed && unavailableLabel}
</p>

// GOOD
<p>
  <b>{label}</b>
  {failed && <span>{unavailableLabel}</span>}
</p>
```

```tsx
// BAD — a text-returning component keeps its old value after the price changes
<span>
  <FormattedPrice value={price} />
  {suffix}
</span>

// GOOD
<span>{`${formatPrice(price, currency)}${suffix ?? ''}`}</span>
```

## Gotchas

- A wrapping `<span>` with no classes lays out exactly like the bare text it holds, in a flex row too, so the change is invisible on an untranslated page. Check any `[&_span]` or `[&>span]` selector on the parent before adding one.
- Admin and back-office UIs that are not translated by visitors can be left out of scope.
