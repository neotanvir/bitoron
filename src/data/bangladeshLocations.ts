export interface District {
  name: string;
  division: string;
  upazilas: string[];
}

export const BANGLADESH_DISTRICTS: District[] = [
  // Dhaka Division
  { name: "Dhaka", division: "Dhaka", upazilas: ["Dhamrai", "Dohar", "Keraniganj", "Nawabganj", "Savar", "Dhaka City (North)", "Dhaka City (South)"] },
  { name: "Faridpur", division: "Dhaka", upazilas: ["Alfadanga", "Bhanga", "Boalmari", "Charbhadrasan", "Faridpur Sadar", "Madhukhali", "Nagarkanda", "Sadarpur", "Saltha"] },
  { name: "Gazipur", division: "Dhaka", upazilas: ["Gazipur Sadar", "Kaliakair", "Kaliganj", "Kapasia", "Sreepur"] },
  { name: "Gopalganj", division: "Dhaka", upazilas: ["Gopalganj Sadar", "Kashiani", "Kotalipara", "Muksudpur", "Tungipara"] },
  { name: "Kishoreganj", division: "Dhaka", upazilas: ["Austagram", "Bajitpur", "Bhairab", "Hossainpur", "Itna", "Karimganj", "Katiadi", "Kishoreganj Sadar", "Kuliarchar", "Mithamain", "Nikli", "Pakundia", "Tarail"] },
  { name: "Madaripur", division: "Dhaka", upazilas: ["Kalkini", "Madaripur Sadar", "Rajoir", "Shibchar"] },
  { name: "Manikganj", division: "Dhaka", upazilas: ["Daulatpur", "Gheor", "Harirampur", "Manikganj Sadar", "Saturia", "Shivalaya", "Singair"] },
  { name: "Munshiganj", division: "Dhaka", upazilas: ["Gazaria", "Lohajang", "Munshiganj Sadar", "Serajdikhan", "Sreenagar", "Tongibari"] },
  { name: "Narayanganj", division: "Dhaka", upazilas: ["Araihazar", "Bandar", "Narayanganj Sadar", "Rupganj", "Sonargaon"] },
  { name: "Narsingdi", division: "Dhaka", upazilas: ["Belabo", "Monohardi", "Narsingdi Sadar", "Palash", "Raipura", "Shibpur"] },
  { name: "Rajbari", division: "Dhaka", upazilas: ["Baliakandi", "Goalandaghat", "Pangsha", "Rajbari Sadar", "Zanjira"] },
  { name: "Shariatpur", division: "Dhaka", upazilas: ["Bhedarganj", "Damudya", "Gosairhat", "Naria", "Shariatpur Sadar", "Zajira"] },
  { name: "Tangail", division: "Dhaka", upazilas: ["Basail", "Bhuapur", "Delduar", "Dhanbari", "Ghatail", "Gopalpur", "Kalihati", "Madhupur", "Mirzapur", "Nagarpur", "Sakhipur", "Tangail Sadar"] },

  // Chattogram Division
  { name: "Bandarban", division: "Chattogram", upazilas: ["Ali Kadam", "Bandarban Sadar", "Thanchi", "Lama", "Naikhongchhari", "Rowangchhari", "Ruma"] },
  { name: "Brahmanbaria", division: "Chattogram", upazilas: ["Akhaura", "Banchharampur", "Brahmanbaria Sadar", "Kasba", "Nabinagar", "Nasirnagar", "Sarail", "Ashuganj", "Bijoynagar"] },
  { name: "Chandpur", division: "Chattogram", upazilas: ["Faridganj", "Haimchar", "Hajiganj", "Kachua", "Matlab North", "Matlab South", "Shahrasti", "Chandpur Sadar"] },
  { name: "Chattogram", division: "Chattogram", upazilas: ["Anwara", "Banshkhali", "Boalkhali", "Chandanaish", "Fatikchhari", "Hathazari", "Karnaphuli", "Lohagara", "Mirsarai", "Patiya", "Panchlaish", "Raozan", "Rangunia", "Sandwip", "Satkania", "Sitakunda"] },
  { name: "Cumilla", division: "Chattogram", upazilas: ["Barura", "Brahmanpara", "Burichang", "Chandina", "Chauddagram", "Daudkandi", "Debidwar", "Homna", "Laksam", "Monohargonj", "Meghna", "Muradnagar", "Nangalkot", "Cumilla Sadar", "Titas"] },
  { name: "Cox's Bazar", division: "Chattogram", upazilas: ["Chakaria", "Cox's Bazar Sadar", "Kutubdia", "Maheshkhali", "Ramu", "Teknaf", "Ukhia", "Pekua"] },
  { name: "Feni", division: "Chattogram", upazilas: ["Chhagalnaiya", "Daganbhuiyan", "Feni Sadar", "Parshuram", "Fulgazi", "Sonavazi"] },
  { name: "Khagrachhari", division: "Chattogram", upazilas: ["Dighinala", "Khagrachhari Sadar", "Lakshmichhari", "Mahalchhari", "Manikchhari", "Matiranga", "Panchhari", "Ramgarh"] },
  { name: "Lakshmipur", division: "Chattogram", upazilas: ["Lakshmipur Sadar", "Raipur", "Ramganj", "Ramgati", "Kamalnagar"] },
  { name: "Noakhali", division: "Chattogram", upazilas: ["Begumganj", "Noakhali Sadar", "Chatkhil", "Companiganj", "Hatiya", "Senbagh", "Subarnachar", "Kabirhat"] },
  { name: "Rangamati", division: "Chattogram", upazilas: ["Bagaichhari", "Barkal", "Kawkhali", "Belaichhari", "Kaptai", "Juraichhari", "Langadu", "Naniarchar", "Rajasthali", "Rangamati Sadar"] },

  // Rajshahi Division
  { name: "Bogra", division: "Rajshahi", upazilas: ["Adamdighi", "Bogra Sadar", "Dhunat", "Dhupchanchia", "Gabtali", "Kahaloo", "Nandigram", "Sariakandi", "Shajahanpur", "Sherpur", "Shibganj", "Sonatala"] },
  { name: "Chapainawabganj", division: "Rajshahi", upazilas: ["Bholahat", "Gomastapur", "Nachole", "Nawabganj Sadar", "Shibganj"] },
  { name: "Joypurhat", division: "Rajshahi", upazilas: ["Akkelpur", "Joypurhat Sadar", "Kalai", "Khetlal", "Panchbibi"] },
  { name: "Naogaon", division: "Rajshahi", upazilas: ["Atrai", "Badalgachhi", "Dhamoirhat", "Manda", "Mahadevpur", "Naogaon Sadar", "Niamatpur", "Patnitala", "Porsha", "Raninagar", "Sapahar"] },
  { name: "Natore", division: "Rajshahi", upazilas: ["Bagatipara", "Baraigram", "Gurudaspur", "Lalpur", "Natore Sadar", "Singra", "Naldanga"] },
  { name: "Pabna", division: "Rajshahi", upazilas: ["Atgharia", "Bera", "Bhangura", "Chatmohar", "Faridpur", "Ishwardi", "Pabna Sadar", "Santhia", "Sujanagar"] },
  { name: "Rajshahi", division: "Rajshahi", upazilas: ["Bagha", "Bagmara", "Charghat", "Durgapur", "Godagari", "Mohanpur", "Paba", "Puthia", "Tanore"] },
  { name: "Sirajganj", division: "Rajshahi", upazilas: ["Belkuchi", "Chauhali", "Kamarkhanda", "Kazipur", "Rayganj", "Shahjadpur", "Sirajganj Sadar", "Tarash", "Ullahpara"] },

  // Khulna Division
  { name: "Bagerhat", division: "Khulna", upazilas: ["Bagerhat Sadar", "Chitalmari", "Fakirhat", "Kachua", "Mollahat", "Mongla", "Morrelganj", "Rampal", "Sarankhola"] },
  { name: "Chuadanga", division: "Khulna", upazilas: ["Alamdanga", "Chuadanga Sadar", "Damurhuda", "Jibannagar"] },
  { name: "Jeshore", division: "Khulna", upazilas: ["Abhaynagar", "Bagherpara", "Chaugachha", "Jhikargachha", "Keshabpur", "Jeshore Sadar", "Manirampur", "Sharsha"] },
  { name: "Jhenaidah", division: "Khulna", upazilas: ["Harinakunda", "Jhenaidah Sadar", "Kaliganj", "Kotchandpur", "Maheshpur", "Shailkupa"] },
  { name: "Khulna", division: "Khulna", upazilas: ["Batiaghata", "Dacope", "Dumuria", "Dighalia", "Koyra", "Paikgachha", "Phultala", "Rupsha", "Terokhada"] },
  { name: "Kushtia", division: "Khulna", upazilas: ["Bheramara", "Daulatpur", "Khoksa", "Kumarkhali", "Kushtia Sadar", "Mirpur"] },
  { name: "Magura", division: "Khulna", upazilas: ["Magura Sadar", "Mohammadpur", "Shalikha", "Sreepur"] },
  { name: "Meherpur", division: "Khulna", upazilas: ["Gangni", "Meherpur Sadar", "Mujibnagar"] },
  { name: "Narail", division: "Khulna", upazilas: ["Kalia", "Lohagara", "Narail Sadar"] },
  { name: "Satkhira", division: "Khulna", upazilas: ["Assasuni", "Debhata", "Kalaroa", "Kaliganj", "Satkhira Sadar", "Shyamnagar", "Tala"] },

  // Barishal Division
  { name: "Barguna", division: "Barishal", upazilas: ["Amtali", "Bamna", "Barguna Sadar", "Betagi", "Patharghata", "Taltali"] },
  { name: "Barishal", division: "Barishal", upazilas: ["Agailjhara", "Babuganj", "Bakerganj", "Banaripara", "Gaurnadi", "Hizla", "Barishal Sadar", "Mehendiganj", "Muladi", "Wazirpur"] },
  { name: "Bhola", division: "Barishal", upazilas: ["Bhola Sadar", "Burhanuddin", "Char Fasson", "Daulatkhan", "Lalmohan", "Manpura", "Tazumuddin"] },
  { name: "Jhalokati", division: "Barishal", upazilas: ["Jhalokati Sadar", "Kathalia", "Nalchhiti", "Rajapur"] },
  { name: "Patuakhali", division: "Barishal", upazilas: ["Bauphal", "Dashmina", "Galachipa", "Kalapara", "Mirzaganj", "Patuakhali Sadar", "Rangabali", "Dumki"] },
  { name: "Pirojpur", division: "Barishal", upazilas: ["Bhandaria", "Kawkhali", "Mathbaria", "Nazirpur", "Pirojpur Sadar", "Nesarabad", "Zianagar"] },

  // Sylhet Division
  { name: "Habiganj", division: "Sylhet", upazilas: ["Ajmiriganj", "Bahubal", "Baniyachong", "Chunarughat", "Habiganj Sadar", "Lakhai", "Madhabpur", "Nabiganj", "Sayestaganj"] },
  { name: "Moulvibazar", division: "Sylhet", upazilas: ["Barlekha", "Juri", "Kamalganj", "Kulaura", "Moulvibazar Sadar", "Rajnagar", "Sreemangal"] },
  { name: "Sunamganj", division: "Sylhet", upazilas: ["Bishwamambharpur", "Chhatak", "Derai", "Dharamapasha", "Dowarabazar", "Jagannathpur", "Jamalganj", "Sullah", "Sunamganj Sadar", "Tahirpur", "Shantiganj"] },
  { name: "Sylhet", division: "Sylhet", upazilas: ["Balaganj", "Beanibazar", "Bishwanath", "Companiganj", "Fenchuganj", "Golapganj", "Gowainghat", "Jaintiapur", "Kanaighat", "Sylhet Sadar", "Zakiganj", "South Surma"] },

  // Rangpur Division
  { name: "Dinajpur", division: "Rangpur", upazilas: ["Birampur", "Birganj", "Biral", "Bochaganj", "Chirirbandar", "Phulbari", "Ghoraghat", "Hakimpur", "Kaharole", "Khansama", "Dinajpur Sadar", "Nawabganj", "Parbatipur"] },
  { name: "Gaibandha", division: "Rangpur", upazilas: ["Phulchhari", "Gaibandha Sadar", "Gobindaganj", "Palashbari", "Sadullapur", "Saghata", "Sundarganj"] },
  { name: "Kurigram", division: "Rangpur", upazilas: ["Bhurungamari", "Char Rajibpur", "Chilmari", "Phulbari", "Kurigram Sadar", "Nageshwari", "Rajarhat", "Raomari", "Ulipur"] },
  { name: "Lalmonirhat", division: "Rangpur", upazilas: ["Aditmari", "Hatibandha", "Kaliganj", "Lalmonirhat Sadar", "Patgram"] },
  { name: "Nilphamari", division: "Rangpur", upazilas: ["Dimla", "Domar", "Jaldhaka", "Kishoreganj", "Nilphamari Sadar", "Saidpur"] },
  { name: "Panchagarh", division: "Rangpur", upazilas: ["Atwari", "Boda", "Debiganj", "Panchagarh Sadar", "Tetulia"] },
  { name: "Rangpur", division: "Rangpur", upazilas: ["Badarganj", "Gangachhara", "Kaunia", "Rangpur Sadar", "Mithapukur", "Pirgachha", "Pirganj", "Taraganj"] },
  { name: "Thakurgaon", division: "Rangpur", upazilas: ["Baliadangi", "Haripur", "Pirganj", "Ranisankhail", "Thakurgaon Sadar"] },

  // Mymensingh Division
  { name: "Jamalpur", division: "Mymensingh", upazilas: ["Baksiganj", "Dewanganj", "Islampur", "Jamalpur Sadar", "Madarganj", "Melandaha", "Sarishabari"] },
  { name: "Mymensingh", division: "Mymensingh", upazilas: ["Trishal", "Dhobaura", "Fulbaria", "Gafargaon", "Gauripur", "Haluaghat", "Ishwarganj", "Mymensingh Sadar", "Muktagachha", "Nandail", "Phulpur", "Bhaluka", "TaraKanda"] },
  { name: "Netrokona", division: "Mymensingh", upazilas: ["Atpara", "Barhatta", "Durgapur", "Khaliajuri", "Kalmakanda", "Kendra", "Madan", "Mohanganj", "Netrokona Sadar", "Purbadhala"] },
  { name: "Sherpur", division: "Mymensingh", upazilas: ["Jhenaigati", "Nakla", "Nalitabari", "Sherpur Sadar", "Sreebardi"] },
];
