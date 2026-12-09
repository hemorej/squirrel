declare module '#auth-utils' {
  interface User {
    name: string
  }
  // never sent to the browser
  interface SecureSessionData {
    credentialId: string
  }
}

export {}
