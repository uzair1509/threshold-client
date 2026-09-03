import { Link } from 'react-router-dom'
import ComingSoonBanner from '../components/ComingSoonBanner'

/**
 * Landing page.
 *
 * The hero shows a real 9709/12 June 2026 ladder — grade a at 61/75 —
 * because the fastest way to explain Threshold is to watch it answer
 * the question. Every number here comes from the database.
 */
export default function Home({ user }) {
  return (
    <div className="home">
      <ComingSoonBanner />
      <header className="hero">
        <div className="hero__in">
          <h1>
            You got 58. <u>Now what?</u>
          </h1>
          <p className="hero__lede">
            Your teacher says &ldquo;good&rdquo;. Your friend swears it&rsquo;s an A.
            Neither of them knows. Threshold checks your mark against every
            boundary Cambridge has actually published.
          </p>
          <div className="hero__btns">
            <Link className="cta lemon" to={user ? '/predictor' : '/auth'}>
              {user ? 'My marks' : 'Check my marks'}
            </Link>
            <Link className="cta chalk" to="/boundaries">Browse boundaries</Link>
          </div>

          <div className="scale-block">
            <span className="sticker">9709/12 &middot; Pure 1 &middot; June 2026</span>
            <div className="scale-top">
              <span className="gap-num">3</span>
              <p className="gap-txt">
                marks off an <b>A</b> that session. One question.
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
          <h2>Same paper. An a at 53 one year, 61 the next.</h2>
          <p className="sec__lede">
            Boundaries move every session, so one number tells you almost
            nothing. Threshold shows you the whole range. A brutal paper
            stops feeling like a verdict once you can see how brutal it was
            for everyone.
          </p>

          <div className="tiles">
            <div className="tile">
              <h3>Straight from the source</h3>
              <p>
                Every threshold Cambridge has published for Maths, Physics,
                Chemistry, Biology and English Language. Read out of their
                own documents.
              </p>
            </div>
            <div className="tile">
              <h3>Drawn to size</h3>
              <p>
                17 marks between b and a. 9 between d and e. In a table those
                look identical. Here you can see which grade is a step and
                which is a cliff.
              </p>
            </div>
            <div className="tile">
              <h3>No sign-up wall</h3>
              <p>
                Boundaries are open to everyone, forever. You only need an
                account if you want Threshold to remember your own marks.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="sec__in">
          <h2>Six papers in, you stop guessing.</h2>
          <p className="sec__lede">
            Log what you scored. Threshold runs it against every real session
            and tells you how often that mark got the grade you want, and how
            far off you were when it didn&rsquo;t.
          </p>

          <div className="steps">
            <Step n="1" t="Tick your papers"
              d="Only the ones you actually sit. Pick variants that never appear together and Threshold tells you before you save, not after." />
            <Step n="2" t="Log the mark"
              d="Timed or untimed. Untimed ones stay out of the average, because a paper you did with the mark scheme open isn't a mark." />
            <Step n="3" t="Get a straight answer"
              d="Average, spread, whether you're climbing, and what that mark earned in every past session. Under four attempts it tells you it doesn't know yet." />
          </div>
        </div>
      </section>

      <section className="sec sun">
        <div className="sec__in">
          <h2>Ask anyone where the A* is. They go quiet.</h2>
          <p className="sec__lede">
            A* isn&rsquo;t awarded on any single paper. It&rsquo;s your weighted
            total across the whole subject, which is why no other site will
            tell you. Threshold weights each paper properly and checks the
            total against every session on record.
          </p>
          <Link className="cta" to={user ? '/overall' : '/auth'}>
            {user ? 'See my total' : 'Find out where you stand'}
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
