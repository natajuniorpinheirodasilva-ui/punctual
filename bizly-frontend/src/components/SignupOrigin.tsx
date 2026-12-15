"use client"

import { useEffect } from "react"
import { rememberOrigin } from "@/lib/signupOrigin"

// In the root layout: notes how the visitor arrived, on whichever page they opened first.
export default function SignupOrigin() {
    useEffect(rememberOrigin, [])
    return null
}
