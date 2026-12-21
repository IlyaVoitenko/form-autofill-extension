// Стартовый набор полей. Значения пустые — их вы вписываете в настройках.
// Ключевые слова: через запятую; с минусом — «если встретилось, это не то поле».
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
];
