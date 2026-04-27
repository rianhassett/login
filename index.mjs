import express from 'express';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import session from 'express-session'
const app = express();
app.set('view engine', 'ejs');
app.use(express.static('public'));
//for Express to get values using the POST method
app.use(express.urlencoded({ extended: true }));
//setting up database connection pool, replace values in red
const pool = mysql.createPool({
    host: "l9dwvv6j64hlhpul.cbetxkdyhwsb.us-east-1.rds.amazonaws.com",
    user: "m0932ebg7hyc7lcd",
    password: "ii9qtwspe7nl1evy",
    database: "pbdb9kmyyf8s0a56",
    connectionLimit: 10,
    waitForConnections: true
});

const requireAuth = (req,res,next) => {
    if(req.session.authenticated){
        next();
    }else{
        res.redirect('/');
    }
}

app.set('trust proxy', 1) // trust first proxy
app.use(session({
  secret: 'keyboard cat',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: true }
}))

//routes
app.get('/', (req, res) => {
    if(req.session.authenticated){
        res.redirect('/welcome')
    }else{
        res.render('login.ejs')
    }
});

const saltRounds = 10;

app.get('/quotes', async (req,res)=>{
    //ANYONE CAN SEE QUOTES, EVEN IF NOT LOGGED IN (as admin)
    let sql = `SELECT * FROM quotes
               NATURAL JOIN authors`
    let [rows] = await pool.query(sql)
    res.render('quotes.ejs',{rows})
})

app.get('/addQuote', requireAuth, async (req, res) =>{
    let sqlCategories = `SELECT DISTINCT category
                      FROM quotes`
    let sqlAuthors = `SELECT authorId, firstName, lastName
                      FROM authors`
    const[categories] = await pool.query(sqlCategories)
    const[authors] = await pool.query(sqlAuthors)
    res.render('addQuotes.ejs',{categories,authors})
})

app.post('/addQuote', requireAuth, async (req,res) => {
    let authorId = req.body.authorId;
    let quote = req.body.quote;
    let category = req.body.category;
    //validate form later
    let params = [authorId,quote,category]
    let sql = `INSERT INTO quotes (authorId,quote,category)
               VALUES (?,?,?)
               `
    await pool.query(sql,params)
    res.redirect('/quotes')
})

app.get('/authors', async (req, res) => {
    let sql = `SELECT firstName,lastName,authorId
                FROM authors
                ORDER BY lastName`
    const [authors] = await pool.query(sql)
    res.render('authors.ejs', { authors })
})

app.get('/deleteAuthor', requireAuth, async (req, res) => {
    const authorId = req.query.authorId;

    let sql = `DELETE FROM authors
               WHERE authorId = ?`;

    let params = [authorId];

    await pool.query(sql, params);

    res.redirect('/authors');
});

app.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        res.clearCookie('connect.sid'); // Name of the default session cookie
        res.redirect('/');
    });
});


//MAKE IT SO FROM THE HOME PAGE THEY CAN UPDATE A QUOTE FROM AN AUTHOR
app.get('/updateQuote', requireAuth, async (req, res) => {
    // <a a href="/updateAuthorQuote?authorId=<%= i.authorId %>">Update Quotes</a>
    let quoteId = req.query.quoteId;
    let quoteSQL = `SELECT * FROM quotes
                    WHERE quoteId = ?`;
    let categorySQL = `SELECT DISTINCT category FROM quotes`
    let authorSQL = `SELECT authorId,
                     firstName,
                     lastName
                     FROM authors`
    let quoteParams = [quoteId]
    const[quoteInfo] = await pool.query(quoteSQL, quoteParams) 
    const[authors] = await pool.query(authorSQL)
    const[categories] = await pool.query(categorySQL)
    res.render('updateQuote.ejs',{quoteInfo,authors,categories})
})

app.post('/updateQuote',requireAuth, async(req,res)=>{
    let quoteId = req.query.quoteId;
    let{authorId,category,quote,likes} = req.body;
    let sql = `UPDATE quotes
    SET
    authorId = ?,
    category = ?,
    quote = ?,
    likes = ?
    WHERE quoteId = ?`;
    let params = [authorId,category,quote,likes,quoteId]
    await pool.query(sql, params)
    res.redirect('/quotes')
})

app.get('/deleteQuote', requireAuth, async(req, res)=>{
    const quoteId = req.query.quoteId;
    let sql = `DELETE FROM quotes
               WHERE quoteId = ?`;

    let params = [quoteId];
    await pool.query(sql, params);
    res.redirect('/quotes');
})

app.get('/updateAuthor', requireAuth, async (req, res) => {
    let authorId = req.query.authorId;
    let sql = `SELECT *, DATE_FORMAT(dob,'%Y-%m-%d')
    ISOdob, DATE_FORMAT(dod,'%Y-%m-%d') ISOdod
    FROM authors
    WHERE authorId = ?`;
    let params = [authorId]
    const[authorInfo] = await pool.query(sql, params) 
    res.render('updateAuthors.ejs',{authorInfo})
})

app.post('/updateAuthor', async (req, res) => {
    let authorId = req.body.authorId
    let firstName = req.body.firstName;
    let lastName = req.body.lastName;
    let dob = req.body.dob;
    let dod = req.body.dod;
    let sex = req.body.sex;
    let sql = `UPDATE authors
    SET
    firstName = ?,
    lastName = ?,
    dob = ?,
    dod = ?,
    sex = ?
    WHERE authorId = ?`;
    let params = [firstName,lastName,dob,dod,sex,authorId]
    await pool.query(sql, params)
    res.redirect('/authors')
})

app.get('/addAuthor', requireAuth, async(req, res)=>{
    res.render('addAuthor.ejs')
})

app.post('/addAuthor', async (req, res) => {
    let firstName = req.body.firstName;
    let lastName = req.body.lastName;
    let dob = req.body.dob;
    let dod = req.body.dod;
    let sex = req.body.sex;
    let profession = req.body.profession;
    let country = req.body.country;
    let biography = req.body.biography;

    let sql = `INSERT INTO authors 
    (firstName, lastName, dob, dod, sex, profession, country, biography)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

    let params = [
        firstName,
        lastName,
        dob,
        dod,
        sex,
        profession,
        country,
        biography
    ];

    await pool.query(sql, params);
    res.redirect('/authors');
});


app.post('/loginProcess', async (req, res) => {
    let { username, password } = req.body;
    let sql = `SELECT * FROM admin WHERE username = ?`;
    let [rows] = await pool.query(sql, [username]);
    if (rows.length === 0) {
        return res.render('login.ejs');
    }
    let hashedPassword = rows[0].password;
    const match = await bcrypt.compare(password, hashedPassword);
    if (match) {
        req.session.authenticated = true;
        req.session.fullName = rows[0].firstName + " " + rows[0].lastName;
        res.redirect('/welcome')
    } else {
        res.render('login.ejs');
    }
});

app.get('/welcome', requireAuth, async (req,res)=>{
    res.render('welcome.ejs', { fullName: req.session.fullName });
})

app.listen(3000, () => {
    console.log("Express server running")
})

