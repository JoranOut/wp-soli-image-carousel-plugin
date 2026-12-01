<?php

namespace Soli\ImageCarousel;

if (!defined('ABSPATH')) exit;

/**
 * Whether the current visitor may see an image attachment in the carousel.
 *
 * Mirrors core REST: a private attachment needs read access to itself, and an
 * attached image needs read access to its parent. Plugins that hide public,
 * published post types behind their own check hook
 * `soli_image_carousel_can_show_attachment`.
 */
function can_show_attachment(int $attachment_id): bool
{
	$status = get_post_status($attachment_id);
	$can    = in_array($status, ['inherit', 'publish'], true) || current_user_can('read_post', $attachment_id);

	$parent = get_post_parent($attachment_id);
	if ($can && $parent) {
		$can = is_post_publicly_viewable($parent) || current_user_can('read_post', $parent->ID);
	}

	return (bool) apply_filters('soli_image_carousel_can_show_attachment', $can, $attachment_id, $parent);
}
