"use client";

import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form"
import { loginValidator } from "@/validators/auth.validators";
import { zodResolver } from "@hookform/resolvers/zod";
import Fields from "@/components/formFields/Fields";
import { loginUser } from "@/http/auth/auth.http";
import { LoginRequestType } from "@/types/auth.types";


export default function LoginForm() {
  const router = useRouter();

  const { handleSubmit, reset, control } = useForm<LoginRequestType>({
    resolver: zodResolver(loginValidator),
    defaultValues: {
      password: '',
      username: ''
    }
  });


  const onSubmit = async (data: LoginRequestType) => {
    try {
      const { role } = await loginUser(data);
      router.replace(`/${role.toLowerCase()}`)
      reset()
    } catch (err: any) {
      console.log(err)
      alert(err.message ?? "Can't connect to server ")
    }
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg sm:p-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
            Finance
          </p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-600">Sign in to your account.</p>
        </div>

        <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>

          <Controller
            name="username"
            control={control}
            render={({ field, fieldState: { error } }) =>
              <Fields label="Username" error={error?.message}>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  {...field}
                  placeholder="Enter Username"
                />
              </Fields>
            } />
          <Controller
            name="password"
            control={control}
            render={({ field, fieldState: { error } }) =>
              <Fields label="Password" error={error?.message}>
                <input
                  {...field}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  placeholder="Enter Password"
                  type="password"
                />
              </Fields>
            } />

          <button
            className="w-full cursor-pointer rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
          >
            Login
          </button>
        </form>
      </section>
    </main>
  );
}
