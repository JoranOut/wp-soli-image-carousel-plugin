/**
 * render.php must not reveal images attached to posts the visitor may not read.
 */
const { test, expect } = require( '@playwright/test' );
const { loginAndGetNonce, authenticatedRest, expectNoPhpDiagnostics } = require( './helpers' );
const { uploadTestImages } = require( './media' );

test.describe( 'Attachment visibility', () => {
	let link;
	const names = {};

	test.beforeAll( async ( { browser } ) => {
		test.setTimeout( 120000 );
		const context = await browser.newContext();
		const admin = await context.newPage();
		const nonce = await loginAndGetNonce( admin );
		const rest = ( route, method, body ) => authenticatedRest( admin, nonce, { route, method, body } );

		const parents = {
			draft: { status: 'draft', title: 'E2E draft parent' },
			private: { status: 'private', title: 'E2E private parent' },
			public: { status: 'publish', title: 'E2E public parent' },
			members: { status: 'publish', title: 'E2E members only' },
		};
		const ids = await uploadTestImages( admin, nonce, 5 );
		const order = [ 'unattached', ...Object.keys( parents ) ];
		for ( const [ i, key ] of order.entries() ) {
			if ( parents[ key ] ) {
				const parent = await rest( '/wp/v2/posts', 'POST', parents[ key ] );
				expect( parent.status ).toBe( 201 );
				const attach = await rest( `/wp/v2/media/${ ids[ i ] }`, 'POST', { post: parent.body.id } );
				expect( attach.status ).toBe( 200 );
			}
			const media = await rest( `/wp/v2/media/${ ids[ i ] }`, 'GET' );
			names[ key ] = media.body.source_url.split( '/' ).pop().replace( /\.png$/, '' );
		}

		const attrs = JSON.stringify( { images: ids.map( ( id ) => ( { id } ) ), showCaptions: true } );
		const page = await rest( '/wp/v2/pages', 'POST', {
			title: 'Carousel visibility e2e',
			status: 'publish',
			content: `<!-- wp:soli/image-carousel ${ attrs } /-->`,
		} );
		expect( page.status ).toBe( 201 );
		link = page.body.link;
		await context.close();
	} );

	async function renderedNames( page ) {
		await page.goto( link );
		await expectNoPhpDiagnostics( page );
		const html = await page.content();
		return Object.keys( names ).filter( ( key ) => html.includes( names[ key ] ) );
	}

	test( 'anonymous visitors only see unattached images and images on public posts', async ( { page } ) => {
		expect( await renderedNames( page ) ).toEqual( [ 'unattached', 'public' ] );
		await expect( page.locator( '.soli-carousel__slide' ) ).toHaveCount( 2 );
	} );

	test( 'the author also sees images attached to their draft and private posts', async ( { page } ) => {
		await loginAndGetNonce( page );
		expect( await renderedNames( page ) ).toEqual( [ 'unattached', 'draft', 'private', 'public', 'members' ] );
		await expect( page.locator( '.soli-carousel__slide' ) ).toHaveCount( 5 );
	} );
} );
