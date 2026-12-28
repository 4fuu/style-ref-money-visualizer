# Money Visualizer style notes

Keep the amount still while the paper moves. The currency symbol opens the picker, so the card needs no separate toolbar or country selector.

## Amount and focus

Use tabular Inter numerals in `#0c1020` and a lighter currency symbol in `#a4a6ae`. Reserve `#0960fa` for the action, selection and native text caret. Only show a caret when the field has focus. Clicking the space after the amount places it at the end.

New digits rise from 0.4 em below the baseline and sharpen over 230 ms. Deleted digits lift away over 160 ms. The animation layer ignores pointer events so the input still handles selection and editing.

## Paper and motion

The orthographic camera keeps note sizes consistent. A 40 × 8 grid bends across the long edge, with a slight twist so the corners move at different rates. Each face uses its own image. As the outgoing note flips over 580 ms, its replacement uncurls and settles over 680 ms. The shadow darkens near contact.

Try `10 → 100 → 1,000 → 10,000` in CNY to inspect a flip, a stack and a strapped bundle. Remove a zero to check the reverse transition. Reduced motion skips the flight and digit animations.

## Layout

Above 640 px of container width the bills sit to the left of the amount. At narrower widths they move above it and the picker opens in the center. The action stays at the bottom in both layouts.
