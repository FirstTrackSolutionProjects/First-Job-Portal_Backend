import bcrypt from "bcrypt";

const hashPassword = (password: string) => {
    const saltRounds = Number(process.env.SALT_ROUNDS ?? 12);
    if (!Number.isInteger(saltRounds) || saltRounds < 10 || saltRounds > 15) {
        throw new Error("SALT_ROUNDS must be an integer between 10 and 15");
    }
    return bcrypt.hash(password, saltRounds);
}

export default hashPassword;