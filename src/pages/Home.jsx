import { Link } from 'react-router-dom'

/**
 * Landing page.
 *
 * The hero shows a real 9709/12 M/J 2026 ladder — grade a at 61/75 —
 * because the fastest way to explain Threshold is to show it answering
 * the question. Every number here is from the database, not invented.
 */
export default function Home({ user }) {
  return (
    <div className="home">
      <header className="hero">
        <div className="hero__in">
          <h1>
            Stop guessing what your <u>mocks actually mean</u>.
          </h1>
          <p className="hero__lede">
            You scored 58 on Pure 1. Nobody tells you what that&rsquo;s worth.
            Threshold checks it against every real Cambridge boundary on
            record and shows you the gap.
          </p>
          <div className="hero__btns">
            <Link className="cta lemon" to={user ? '/predictor' : '/auth'}>
              {user ? 'Go to my predictor' : 'Check my marks'}
            </Link>
            <Link className="cta chalk" to="/boundaries">Browse boundaries</Link>
          </div>

          <div className="scale-block">
            <span className="sticker">9709/12 &middot; Pure 1 &middot; M/J 2026</span>
            <div className="scale-top">
              <span className="gap-num">3</span>
              <p className="gap-txt">
                marks between 58 and a grade <b>a</b> in that session.
                That&rsquo;s one question &mdash; not a different brain.
              </p>
            </div>

            <div className="needle">
              <div className="needle-in">
                <div className="needle-tag">You &middot; 58</div>
                <div className="needle-pin"></div>
              </div>
            </div>
            <div className="bands">
              <span className="band b-u">u</span>
              <span className="band b-e">e</span>
              <span className="band b-d">d</span>
              <span className="band b-c">c</span>
              <span className="band b-b">b</span>
              <span className="band b-a">a</span>
            </div>
            <div className="scale-marks">
              <span>0</span><span>16</span><span>25</span><span>34</span>
              <span>44</span><span>61</span><span>75</span>
            </div>
          </div>
        </div>
      </header>

      <section className="sec pale">
        <div className="sec__in">
          <h2>Boundaries move. A single number is a lie.</h2>
          <p className="sec__lede">
            The grade a line for Pure 1 has sat as low as 53 and as high as
            61 in recent sessions. Threshold shows you the whole range, every
            session on record, so a hard paper doesn&rsquo;t feel like a verdict.
          </p>

          <div className="tiles">
            <div className="tile">
              <h3>Every published threshold</h3>
              <p>
                Maths, Physics, Chemistry, Biology and English Language.
                Scraped straight from Cambridge&rsquo;s own documents, not
                copied off a forum.
              </p>
            </div>
            <div className="tile">
              <h3>Drawn to scale</h3>
              <p>
                A 17-mark gap between b and a and a 9-mark gap between d and e
                look identical in a table. They are not the same thing.
              </p>
            </div>
            <div className="tile">
              <h3>Free, no account</h3>
              <p>
                The boundary browser needs no sign-up at all. An account is
                only for tracking your own marks.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="sec__in">
          <h2>A grade is a number you can move.</h2>
          <p className="sec__lede">
            Log what you scored on a past paper. Threshold runs it against
            every published boundary for that component and tells you how
            often that mark would have landed the grade you want.
          </p>

          <div className="steps">
            <Step n="1" t="Pick your papers"
              d="Tick only the components you actually sit. Threshold warns you if the variants don't match a real timetable." />
            <Step n="2" t="Log your marks"
              d="Mark, session, timed or not. Untimed attempts are excluded from the forecast because they inflate the average." />
            <Step n="3" t="See the honest read"
              d="Average, spread, trend, and what that mark earned in each past session. Below four attempts it tells you it doesn't know yet." />
          </div>
        </div>
      </section>

      <section className="sec sun">
        <div className="sec__in">
          <h2>Where the A* actually sits.</h2>
          <p className="sec__lede">
            A* is awarded on your weighted total across the whole subject,
            never on one paper &mdash; which is why no other site can tell you
            where you stand. Threshold weights each paper properly and checks
            the total against every session.
          </p>
          <Link className="cta" to={user ? '/overall' : '/auth'}>
            {user ? 'See my total' : 'Get started free'}
          </Link>
        </div>
      </section>
    </div>
  )
}

function Step({ n, t, d }) {
  return (
    <div className="step">
      <span className="step__n">{n}</span>
      <div>
        <h3>{t}</h3>
        <p>{d}</p>
      </div>
    </div>
  )
}
