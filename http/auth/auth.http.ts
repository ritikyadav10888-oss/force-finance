import { LoginRequestType, LoginResponseType } from "@/types/auth.types";

export const loginUser = async (payload: LoginRequestType): Promise<LoginResponseType> => {
    try {
        const response = await fetch("/api/auth/login", {
            method: "POST",
            body: JSON.stringify(payload),
            headers: {
                "Content-Type": "application/json"
            }
        })

        if (!response.ok) {
            const errorRespose: any = await response.json();
            console.log(errorRespose)
            throw Error(errorRespose.error ?? "Can't login due to some reason")
        }

        return response.json();

    } catch (err: any) {
        throw Error(err.message ?? "Can't connect to server")
    }

    // user data is store in the cookies 

}

