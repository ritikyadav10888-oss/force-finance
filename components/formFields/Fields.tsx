import React from 'react'

interface FieldsProps {
    label: string
    error?: string
    children: React.ReactNode
}

const Fields = ({ label, error, children }: FieldsProps) => {
    return (
        <div>
            <label
                className="mb-1.5 block text-sm font-medium text-slate-700"
                htmlFor="username"
            >
                {label}
            </label>
            {children}
            {error && (
                <p className="mt-1 text-sm text-red-700" id="username-error">
                    {error}
                </p>
            )}
        </div>

    )
}

export default Fields