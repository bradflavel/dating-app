"use client";
import { startTransition, useActionState, type FormEvent } from "react";

/**
 * Runs a server action from a form's onSubmit instead of its `action` prop.
 *
 * React 19 resets a form after an `action` prop finishes. With controlled inputs that
 * leaves the screen out of sync with state, and choices visibly disappear after a
 * validation error. Dispatching inside a transition keeps the same pending/state
 * behaviour without the automatic reset.
 */
export function useFormAction<S>(
  action: (state: Awaited<S>, formData: FormData) => S | Promise<S>,
  initial: Awaited<S>,
) {
  const [state, dispatch, pending] = useActionState(action, initial);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return { state, pending, onSubmit };
}
