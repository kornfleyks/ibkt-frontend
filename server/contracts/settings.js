// The settings of the adoption contract that live in the server's environment, never in the repository: the bank account
// that the adoption fee is paid into is financial data. The contract is refused until the four bank settings are set.
//
//   CONTRACT_BANK_NAME            the bank
//   CONTRACT_BANK_ACCOUNT_NAME    the name of the account
//   CONTRACT_BANK_ACCOUNT_NUMBER  the account number
//   CONTRACT_BANK_SORT_CODE       the sort code
//   CONTRACT_AGENCY_EMAIL         optional, the agency email shown in the contract (default info@IttyBittyKittyTails.com)
//   CONTRACT_AGENCY_PHONE         optional, the agency phone number shown in the contract
//   CONTRACT_AGENCY_ADDRESS       optional, the agency address shown in the contract

const MAX = 120;
const env = (name) => String(process.env[name] ?? "").replace(/\s+/g, " ").trim().slice(0, MAX);

// { bank: { name, accountName, accountNumber, sortCode }, agency: { email, phone, address }, missing: [setting names] }
export function contractSettings() {
  const bank = { name: env("CONTRACT_BANK_NAME"), accountName: env("CONTRACT_BANK_ACCOUNT_NAME"), accountNumber: env("CONTRACT_BANK_ACCOUNT_NUMBER"), sortCode: env("CONTRACT_BANK_SORT_CODE") };
  const missing = [
    ["CONTRACT_BANK_NAME", bank.name],
    ["CONTRACT_BANK_ACCOUNT_NAME", bank.accountName],
    ["CONTRACT_BANK_ACCOUNT_NUMBER", bank.accountNumber],
    ["CONTRACT_BANK_SORT_CODE", bank.sortCode],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  return { bank, agency: { email: env("CONTRACT_AGENCY_EMAIL") || "info@IttyBittyKittyTails.com", phone: env("CONTRACT_AGENCY_PHONE"), address: env("CONTRACT_AGENCY_ADDRESS") }, missing };
}
