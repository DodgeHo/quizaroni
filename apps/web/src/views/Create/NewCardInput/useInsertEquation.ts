import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Adds `\(\)` to a text field with the cursor inside, or around the selected
 * text. Without an earlier visit to the field, it goes at the end.
 */
export const useInsertEquation = (
    value: string,
    onChange: (value: string) => void
) => {
    const fieldRef = useRef<HTMLTextAreaElement>(null);
    const visited = useRef(false);
    const cursor = useRef<number>();

    // After React has written the new text, which moves the cursor to the end.
    useLayoutEffect(() => {
        if (cursor.current === undefined) return;
        fieldRef.current?.setSelectionRange(cursor.current, cursor.current);
        cursor.current = undefined;
    }, [value]);

    const onFocus = useCallback(() => {
        visited.current = true;
    }, []);

    const insert = () => {
        const field = fieldRef.current;
        if (!field) return;
        const start = visited.current ? field.selectionStart : value.length;
        const end = visited.current ? field.selectionEnd : value.length;
        const equation = `\\(${value.slice(start, end)}\\)`;
        const inside = start + equation.length - 2;
        field.focus();
        field.setSelectionRange(start, end);
        // Deprecated, but the only way that keeps the browser's undo.
        if (document.execCommand?.('insertText', false, equation)) {
            field.setSelectionRange(inside, inside);
            return;
        }
        cursor.current = inside;
        onChange(value.slice(0, start) + equation + value.slice(end));
    };

    return { fieldRef, insert, onFocus };
};
