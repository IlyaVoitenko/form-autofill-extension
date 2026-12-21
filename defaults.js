// Стартовый набор полей. Значения пустые — их вы вписываете в настройках.
// Ключевые слова: через запятую; с минусом — «если встретилось, это не то поле».
// Увеличивайте при добавлении полей: новые поля подмешаются к уже сохранённым.
const DEFAULTS_VERSION = 2;

const DEFAULT_FIELDS = [
  {
    label: 'First name',
    value: '',
    keywords: 'first name, firstname, given name, fname, forename, имя, ім\'я',
  },
  {
    label: 'Last name',
    value: '',
    keywords: 'last name, lastname, family name, surname, lname, фамилия, прізвище',
  },
  {
    label: 'Full name',
    value: '{First name} {Last name}',
    keywords:
      'full name, fullname, your name, legal name, name, фио, полное имя, имя и фамилия, ' +
      '-first, -last, -middle, -company, -user, -username, -file, -school, -university, -employer, -organization, -card',
  },
  {
    label: 'Email',
    value: '',
    keywords: 'email, e-mail, email address, mail, электронная почта, почта, пошта',
  },
  {
    label: 'Phone',
    value: '',
    keywords:
      'phone, phone number, mobile, mobile number, telephone, tel, cell, contact number, телефон, номер телефона, ' +
      '-country code, -extension',
  },
  {
    label: 'Country',
    value: '',
    keywords: 'country, country name, country of residence, страна, країна, -phone, -code',
  },
  {
    label: 'City',
    value: '',
    keywords:
      'city, city you live in, current city, town, location, current location, address-level2, where are you based, город, місто',
  },
  {
    label: 'LinkedIn',
    value: '',
    keywords: 'linkedin, linkedin profile, linkedin url, linked in, -hear',
  },
  {
    label: 'Portfolio / Website',
    value: '',
    keywords:
      'portfolio, website, personal website, personal site, portfolio url, homepage, url, сайт, портфолио, ' +
      '-linkedin, -github, -company',
  },
  {
    label: 'GitHub',
    value: '',
    keywords: 'github, github profile, github url, -hear',
  },
  {
    label: 'Address',
    value: '',
    keywords:
      'address, street address, address line 1, street, address-line1, адрес, адреса, ' +
      '-email, -mail, -web, -ip, -line 2, -line2',
  },
  {
    label: 'Postal code',
    value: '',
    keywords:
      'postal code, postcode, post code, zip, zip code, zipcode, postal, plz, code postal, ' +
      'почтовый индекс, индекс, поштовий індекс, індекс',
  },
  {
    label: 'State / Region',
    value: '',
    keywords: 'state, province, region, state province, county, address-level1, область, регион, регіон, -country',
  },
  {
    label: 'Nationality',
    value: '',
    keywords: 'nationality, citizenship, гражданство, громадянство',
  },
  {
    label: 'Current company',
    value: '',
    keywords:
      'current company, current employer, company, company name, employer, organization, компания, компанія, ' +
      '-website, -url, -site, -size, -linkedin',
  },
  {
    label: 'Job title',
    value: '',
    keywords: 'job title, current title, current position, current role, должность, посада',
  },
  {
    label: 'Years of experience',
    value: '',
    keywords: 'years of experience, total experience, years experience, опыт работы, досвід роботи',
  },
  {
    label: 'Salary expectations',
    value: '',
    keywords:
      'salary expectations, expected salary, desired salary, salary, compensation expectations, ' +
      'ожидаемая зарплата, зарплатные ожидания, очікувана зарплата',
  },
  {
    label: 'Notice period',
    value: '',
    keywords: 'notice period, availability, start date, earliest start date, when can you start',
  },
  {
    label: 'Work authorization',
    value: '',
    keywords:
      'work authorization, authorized to work, legally authorized, right to work, eligible to work, work permit',
  },
  {
    label: 'Visa sponsorship',
    value: '',
    keywords: 'visa sponsorship, sponsorship, require sponsorship',
  },
  {
    label: 'Telegram',
    value: '',
    keywords: 'telegram, telegram username, -hear',
  },
];
