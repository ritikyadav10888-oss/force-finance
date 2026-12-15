"use client";

import type { ComponentProps } from "react";

/**
 * Form fields that submit their GET form as soon as the value changes, so picking a
 * venue or a date switches the page immediately (the form's "Show" button still works).
 */
export function AutoSubmitSelect(props: ComponentProps<"select">) {
    return (
        <select
            {...props}
            onChange={(event) => {
                props.onChange?.(event);
                event.currentTarget.form?.requestSubmit();
            }}
        />
    );
}

export function AutoSubmitDateInput(props: Omit<ComponentProps<"input">, "type">) {
    return (
        <input
            {...props}
            onChange={(event) => {
                props.onChange?.(event);
                // Only once a full date is chosen (typing a partial date leaves the value empty).
                if (/^\d{4}-\d{2}-\d{2}$/.test(event.currentTarget.value)) {
                    event.currentTarget.form?.requestSubmit();
                }
            }}
            type="date"
        />
    );
}
